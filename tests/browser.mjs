import { checkSolid } from "./solid.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {
  mkdtemp,
  symlink,
  copyFile,
  readFile,
  rm,
  appendFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
const { chromium } = createRequire(
  new URL("../web/package.json", import.meta.url),
)("playwright");
const root = fileURLToPath(new URL("../", import.meta.url));
const dir = await mkdtemp(join(tmpdir(), "rc-lab-test-"));
await copyFile(join(root, "profiles/Example.json"), join(dir, "Example.json"));
await copyFile(join(root, "profiles/Drift.json"), join(dir, "Drift.json"));
const pages = process.argv.includes("--pages");
if (pages)
  await symlink(join(root, "web/dist-pages"), join(dir, "rc_car_design"));
const url = pages
  ? "http://127.0.0.1:18742/rc_car_design/"
  : "http://127.0.0.1:18741";
const server = spawn(
  pages ? "python3" : "./run.sh",
  pages
    ? ["-m", "http.server", "18742", "--bind", "127.0.0.1", "--directory", dir]
    : [],
  {
    cwd: root,
    env: { ...process.env, RC_PORT: "18741", RC_PROFILES: dir },
    stdio: "inherit",
  },
);
let browser;
try {
  for (let n = 0; n < 60; n++) {
    if (server.exitCode !== null) throw Error("Test server did not start");
    if (
      await fetch(url)
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await wait(100);
  }
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
  });
  const context = await browser.newContext({
    viewport: { width: 1320, height: 900 },
  });
  const p = await context.newPage();
  const failures = [];
  p.on("pageerror", (e) => failures.push(e.message));
  p.on("dialog", (d) => d.accept());
  p.setDefaultTimeout(4000);
  await p.route("**/*", (route) => {
    if (
      pages
        ? route.request().url().startsWith(url)
        : new URL(route.request().url()).origin === url
    )
      return route.continue();
    failures.push(route.request().url());
    return route.abort();
  });
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const check = (selector, text) =>
    p.locator(selector).filter({ hasText: text }).first().waitFor();
  const field = (name) => p.getByRole("spinbutton", { name, exact: true });
  const grip = (name) => p.getByRole("slider", { name, exact: true });
  async function dragGrip(name, dx, dy) {
    const target = grip(name);
    const { x, y, scale } = await target.evaluate((el) => {
      const m = el.getScreenCTM();
      return { x: m.e, y: m.f, scale: el.ownerSVGElement.getScreenCTM().a };
    });
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + dx * scale, y - dy * scale, { steps: 6 });
    await check(".handleInfo", name.replace(/^(Left|Right) /, ""));
    await p.mouse.up();
    await p.locator("button.primary:enabled").first().waitFor();
  }
  await p.goto(url);
  const settled = () => p.locator(".sweepResults[aria-busy=false]").waitFor();
  await settled();
  assert.equal(await p.locator("aside input[type=range]").count(), 15);
  await p.locator("#travel").press("End");
  await check(".readouts", "69.66°");
  await check(".readouts", "+5.95°");
  await click("Setup B");
  await check(".readouts", "-5.09°");
  await click("Setup A");
  await click("±100");
  await settled();
  assert.equal(await p.locator("#travel").getAttribute("min"), "-100");
  await p.locator("#travel").press("End");
  await check(".rack output", "+100.0");
  await check(".errorBox", "Unreachable");
  await click("Centre");
  await p.evaluate(() => {
    window.previewChanges = new Set();
    window.blank = false;
    const assembly = document.querySelector(".mechanism");
    new MutationObserver(() => {
      if (!assembly.querySelector(".rackHandle")) window.blank = true;
      window.previewChanges.add(
        assembly.querySelector("[data-handle=arm]")?.getAttribute("transform"),
      );
    }).observe(assembly, { attributes: true, subtree: true, childList: true });
  });
  const rodSlider = grip("Tie rod slider");
  const rect = await rodSlider.boundingBox();
  await p.mouse.move(rect.x + rect.width * 0.5, rect.y + rect.height / 2);
  await p.mouse.down();
  await p.mouse.move(rect.x + rect.width * 0.12, rect.y + rect.height / 2, {
    steps: 26,
  });
  await p.mouse.up();
  await check(".errorBox", "Unreachable");
  assert.equal(
    await field("Tie rod").inputValue(),
    await rodSlider.inputValue(),
  );
  assert.ok(await p.evaluate(() => window.previewChanges.size >= 4));
  await field("Tie rod").fill("");
  await check("aside .warning", "rod");
  assert.equal(await p.locator(".rackHandle").count(), 1);
  await field("Tie rod").fill("50.25");
  await settled();
  assert.equal(await p.evaluate(() => window.blank), false);
  await click("Open profile");
  await click("Example");
  await p.locator("dialog").waitFor({ state: "hidden" });
  assert.equal(await field("Tie rod").inputValue(), "40");
  await settled();
  await p.locator("#travel").fill("4.5");
  await check(".readouts", "17.48°");
  const box = await p.locator(".rackHandle").boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down();
  await p.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2);
  await p.mouse.up();
  await check(".readouts", "23.66°");
  await click("Overlay B");
  assert.equal(await p.locator(".mechanism polygon").count(), 2);
  await click("Setup B");
  await check(".readouts", "31.59°");
  await click("Centre");
  await check(".readouts", "+0.54°");
  await click("4.58 mm");
  await check(".readouts", "4.58");
  await p.locator(".chart").click({ position: { x: 105, y: 123 } });
  await click("Setup B");
  await click("Export");
  const downloaded = p.waitForEvent("download");
  await click("Download comparison CSV");
  const csv = await readFile(await (await downloaded).path(), "utf8");
  const expected = (
    await readFile(join(root, "docs/steering-comparison.csv"), "utf8")
  )
    .trim()
    .split("\n");
  const lines = csv.trim().split(/\r?\n/);
  assert.equal(lines.length, 11);
  lines.forEach((line, i) =>
    assert.equal(
      line.toLowerCase(),
      expected[i].toLowerCase() + (i ? ",clear" : ",status"),
    ),
  );
  await p.pdf({
    path: process.env.RC_TEST_PDF || join(dir, "sheet.pdf"),
    preferCSSPageSize: true,
    printBackground: true,
  });
  await p.locator("summary").filter({ hasText: "Frame rails" }).click();
  await field("Right rail X").fill("39");
  await check(".compare", "Overlap");
  await click("Overlap");
  await check(".readouts", "Overlap");
  await click("Centre");
  await check(".readouts", "13.72");
  await click("Setup A");
  await click("Handles");
  assert.equal(await p.locator(".grip").count(), 0);
  await click("Handles");
  await click("Zoom in");
  for (const [name, side, dx, dy, value] of [
    ["Steering arm", "Left ", 0, -2, 17],
    ["Tie rod", "Right ", 3, 0, 43],
    ["Pivot half-spacing", "Left ", -3, 0, 63],
    ["Rack half-spacing", "Right ", 3, 0, 23],
    ["Rack Y", "", 0, 2, -13],
  ]) {
    await dragGrip(side + name, dx, dy);
    assert.ok(
      Math.abs(Number(await field(name).inputValue()) - value) < 0.25,
      name,
    );
    if (side)
      assert.equal(
        await grip("Left " + name).getAttribute("aria-valuenow"),
        await grip("Right " + name).getAttribute("aria-valuenow"),
      );
    await click("Reset active setup");
    await check(".readouts", "20.00");
  }
  await click("Fit view");
  await grip("Rack Y").press("ArrowUp");
  assert.equal(await field("Rack Y").inputValue(), "-14.9");
  await grip("Rack Y").press("Shift+ArrowDown");
  assert.equal(await field("Rack Y").inputValue(), "-15.9");
  await click("Reset active setup");
  await check(".readouts", "20.00");
  await field("Tie rod").fill("10");
  await check(".errorBox", "Unreachable");
  assert.equal(await p.locator(".rackHandle").count(), 1);
  assert.equal(await p.locator(".jointMismatch").count(), 2);
  await check(".errorBox", "Left joint offset 17.72 mm");
  assert.deepEqual(await p.locator(".readouts b").allTextContents(), [
    "—",
    "—",
    "—",
    "—",
  ]);
  assert.equal(await p.locator(".closest").count(), 0);
  const previewRack = await p.locator(".rackHandle").boundingBox();
  const centreX = previewRack.x + previewRack.width / 2;
  const centreY = previewRack.y + previewRack.height / 2;
  await p.mouse.move(centreX, centreY);
  await p.mouse.down();
  await p.mouse.move(centreX + 45, centreY);
  await p.mouse.up();
  await check(".rack output", "+6.0");
  await check(".errorBox", "Left joint offset 23.38 mm");
  await click("Export");
  const invalidDownload = p.waitForEvent("download");
  await click("Download comparison CSV");
  const invalidCsv = await readFile(
    await (await invalidDownload).path(),
    "utf8",
  );
  for (const line of invalidCsv.split(/\r?\n/).slice(1, 6)) {
    assert.deepEqual(line.split(",").slice(4, 7), ["", "", ""]);
    assert.match(line, /Unreachable/);
  }
  await click("Centre");
  await dragGrip("Right Tie rod", 29, 11);
  assert.equal(await p.locator(".jointMismatch").count(), 0);
  assert.ok(Number(await field("Tie rod").inputValue()) > 40);
  await field("Tie rod").fill("-1");
  await check("aside .warning", "rod");
  await click("Reset active setup");
  await check(".readouts", "20.00");
  assert.equal(await p.locator(".jointMismatch").count(), 0);
  await click("Copy A to B");
  await check(".compare", "Identical");
  await field("Steering arm").fill("12");
  await check(".compare", "4.58 mm");
  await click("Save");
  await p.getByLabel("Profile name").fill("Trial");
  await click("Save profile");
  await check(".toast", "Trial");
  await p.reload();
  await click("Open profile");
  await click("Trial");
  await check(".profile", "Trial");
  await check(".compare", "4.58 mm");
  if (pages) {
    const other = await p.context().newPage();
    await other.goto(url);
    const press = (name) =>
      other.getByRole("button", { name, exact: true }).click();
    await press("Open profile");
    await press("Trial");
    await other.locator(".profile").filter({ hasText: "Trial" }).waitFor();
    await press("Save");
    await press("Save profile");
    await other.locator(".toast").waitFor();
    await other.close();
  } else await appendFile(join(dir, "Trial.json"), "\n");
  await click("Save");
  await click("Save profile");
  await check("dialog", "File changed");
  await click("Close");
  await click("Open profile");
  await click("Drift");
  await settled();
  await click("Suspension");
  await check(".wheelCheck", "Steering arm");
  await click("Positive full steering");
  await check(".wheelCheck", "Upper wishbone");
  await check(".wheelCheck", "Damper");
  await click("Show clashes");
  await click("Negative full steering");
  await check(".wheelCheck", "Lower wishbone");
  await field("Hub offset").fill("18");
  await check(".wheelCheck", "No wheel contact found");
  await check(".lockTest + .labField + small", "206.0 mm");
  await field("Hub offset").fill("8");
  await check(".wheelCheck", "Wheel contact detected");
  await click("Normal view");
  await click("Centre steering");
  await click("Servo");
  await check(".labBelow", "101 / 101");
  await field("Shaft Y").fill("-90");
  await check(".errorBox", "cannot reach");
  await click("Align at neutral");
  await field("Horn radius").fill("22");
  await field("Steering input").fill("50");
  await check(".metrics", "29.00");
  await click("Neutral");
  await click("Motor & throttle");
  await field("Throttle").fill("50");
  await check(".metrics", "10.40");
  await check(".metrics", "12.07");
  await click("3D assembly");
  await p.locator(".scene canvas, .scene svg").waitFor();
  const height = field("Ground clearance");
  const heightSlider = grip("Ground clearance slider");
  await heightSlider.press("Home");
  await check(".chassisHeight", "Screws reach the ground");
  await heightSlider.press("End");
  await check(".chassisHeight", "Motor extends below");
  await height.fill("6.125");
  await click("+0.5 mm");
  assert.equal(await heightSlider.inputValue(), "6.625");
  await click("Suspension");
  await p.locator(".chassisHeight > summary").click();
  assert.equal(await height.inputValue(), "6.625");
  await click("−0.5 mm");
  await click("Body designer");
  await check(".rulerReadout", "Shell");
  await click("Top");
  await p.locator('.rulerOverlay [data-axis="L"]').waitFor();
  await p
    .locator('.rulerOverlay [data-axis="H"]')
    .waitFor({ state: "detached" });
  await check(".rulerReadout", "H 102.00");
  await click("Rulers");
  assert.equal(await p.locator(".rulerReadout").count(), 0);
  await click("Rulers");
  await check(".rulerReadout", "W 198.00");
  await click("Orbit");
  await p.locator(".chassisHeight > summary").click();
  assert.equal(await height.inputValue(), "6.125");
  const linked = p.getByLabel("Link front and rear");
  await linked.uncheck();
  await field("Rear clearance").fill("4.125");
  await check(".heightReadings", "-0.45°");
  await click("+0.5 mm");
  assert.equal(await field("Front clearance").inputValue(), "6.625");
  assert.equal(await field("Rear clearance").inputValue(), "4.625");
  await linked.check();
  assert.equal(await height.inputValue(), "6.625");
  await click("Restore template height");
  await click("3D assembly");
  assert.equal(await height.inputValue(), "7");
  const sceneFrame = async () =>
    p.locator(".scene canvas").evaluate((canvas) => canvas.toDataURL());
  const testSpin = async () => {
    const frame = await sceneFrame();
    await wait(170);
    assert.ok(
      frame !== (await sceneFrame()),
      "Drive preview should rotate under power",
    );
  };
  await check("output[aria-label='Motor direction']", "Forward");
  await testSpin();
  await field("Motor input").fill("-50");
  await check("output[aria-label='Motor direction']", "Reverse");
  assert.equal(await grip("Motor input slider").inputValue(), "-50");
  await testSpin();
  await click("Motor & throttle");
  assert.equal(await field("Throttle").inputValue(), "-50");
  await check(".metrics", "-12.07");
  await click("Mounted drive");
  await p.locator(".scene canvas").waitFor();
  await testSpin();
  await click("Pause gears");
  await wait(100);
  const still = await sceneFrame();
  await wait(200);
  assert.ok(
    still === (await sceneFrame()),
    "Paused drive must hold the rotor still",
  );
  await click("Run gears");
  await click("Motor cutaway");
  await click("Gear diagram");
  await click("3D assembly");
  await click("Stop motor");
  await check("output[aria-label='Motor direction']", "Stopped");
  assert.equal(await field("Motor input").inputValue(), "0");
  await field("Shell opacity").fill("35");
  const shell = p.getByRole("button", { name: "Shell", exact: true });
  assert.equal(await shell.getAttribute("aria-pressed"), "true");
  await field("Explode").fill("15");
  assert.equal(await grip("Shell opacity slider").inputValue(), "35");
  await shell.click();
  assert.equal(await shell.getAttribute("aria-pressed"), "false");
  await shell.click();
  assert.equal(await field("Shell opacity").inputValue(), "35");
  await field("Explode").fill("0");
  await shell.click();
  await field("Wheelbase").fill("260");
  await click("Top");
  // The workbench keeps the active model and edits while its panels resize.
  const sceneWidth = () => p.locator(".scene").evaluate((el) => el.clientWidth);
  const initialWidth = await sceneWidth();
  await click("Hide panels");
  assert.ok((await sceneWidth()) > initialWidth);
  assert.ok(await p.locator("main > aside").isHidden());
  await p.setViewportSize({ width: 1920, height: 1080 });
  await p.waitForFunction(() => {
    const host = document.querySelector(".scene");
    const render = host.firstElementChild;
    return (
      host.clientWidth > 1800 &&
      host.clientHeight > 900 &&
      render.clientWidth === host.clientWidth &&
      render.clientHeight === host.clientHeight
    );
  });
  if (await p.evaluate(() => document.fullscreenEnabled)) {
    await click("Enter fullscreen");
    await click("Exit fullscreen");
    await click("Enter fullscreen");
    await p.waitForFunction(() => !!document.fullscreenElement);
    await p.evaluate(() => document.exitFullscreen());
    await p.getByRole("button", { name: "Enter fullscreen" }).waitFor();
  }
  await click("Show panels");
  assert.equal(await field("Wheelbase").inputValue(), "260");
  assert.equal(
    await p
      .getByRole("button", { name: "Top", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  await click("Show details");
  await p
    .locator(".workspace > .labBelow")
    .first()
    .evaluate((el) => {
      if (el.getBoundingClientRect().top >= innerHeight)
        throw Error("Details not in view");
    });
  await click("Back to preview");
  assert.equal(await p.locator(".workspace").evaluate((el) => el.scrollTop), 0);
  await p.setViewportSize({ width: 1320, height: 900 });
  await click("Orbit");
  const meshes = [];
  for (const name of [
    "Deck",
    "Servo horn",
    "Tie rod",
    "Drag link",
    "Fit strip",
    "Body shell",
  ]) {
    await p.getByLabel("Printable part").selectOption({ label: name });
    const download = p.waitForEvent("download");
    await click("Export STL");
    const data = await readFile(await (await download).path());
    meshes.push([name, data]);
  }
  await p.getByLabel("Printable part").selectOption({ label: "Fit strip" });
  for (const size of ["1", "6"]) {
    await field("Mount hole Ø").fill(size);
    const strip = p.waitForEvent("download");
    await click("Export STL");
    checkSolid("Fit strip " + size, await readFile(await (await strip).path()));
  }
  await field("Mount hole Ø").fill("3.2");
  await p.getByLabel("Import STL").setInputFiles({
    name: "Trial.stl",
    mimeType: "model/stl",
    buffer: meshes[4][1],
  });
  await click("Centre on deck");
  assert.equal(await field("Part y").inputValue(), "-130");
  await check(".rulerReadout", "L 12.00");
  await check(".rulerReadout", "W 52.00");
  await field("Part yaw").fill("35");
  await check(".rulerReadout", "L 39.66");
  await check(".rulerReadout", "W 49.48");
  await p.getByLabel("Import STL").setInputFiles({
    name: "broken.stl",
    mimeType: "model/stl",
    buffer: Buffer.alloc(128),
  });
  await check(".parts .warning", "Expected");
  assert.equal(
    await p.getByLabel("Imported part").locator("option").count(),
    1,
  );
  await click("Body designer");
  await field("Motor input").fill("-25");
  await check("output[aria-label='Motor direction']", "Reverse");
  await click("Stop motor");
  await field("Shell opacity").fill("0");
  await p.locator(".rulerReadout").waitFor({ state: "detached" });
  assert.equal(await grip("Shell opacity slider").inputValue(), "0");
  await field("Shell opacity").fill("100");
  await field("Overhang").fill("30");
  assert.ok(await p.getByRole("button", { name: "Export STL" }).isDisabled());
  await field("Overhang").fill("58");
  await field("Roof height").fill("122");
  await check(".rulerReadout", "L 376.00");
  await check(".rulerReadout", "H 110.00");
  await click("Paint #228d80");
  await click("Parts designer");
  const choosePart = async (name) => {
    await p.getByLabel("Find a part").fill(name);
    await p
      .locator(".catalogue .partChoice")
      .filter({ hasText: name })
      .first()
      .click();
    await p.getByLabel("Find a part").fill("");
  };
  assert.equal(await field("Horn radius").inputValue(), "22");
  await field("Horn radius").fill("23");
  await check(".rulerReadout", "Part");
  await field("Link holes").fill("3");
  await click("Duplicate");
  await field("Horn radius").fill("29");
  await p.getByLabel("Part name").fill("Long horn");
  const getFile = async (name) => {
    // Headless Chrome may render the 2400 px studio image in software.
    const download = p.waitForEvent("download", {
      timeout: name === "Save render PNG" ? 15000 : 4000,
    });
    await click(name);
    return readFile(await (await download).path());
  };
  const plain = await getFile("Export STL");
  checkSolid("Long horn", plain);
  const texture = p.getByRole("combobox", { name: "Texture", exact: true });
  await texture.selectOption("Carbon weave");
  await field("Tile width").fill("7");
  await field("Rotation").fill("45");
  await field("Relief").fill("23");
  await click("Studio");
  assert.equal(await p.locator(".rulerReadout").count(), 0);
  const rendered = await getFile("Save render PNG");
  assert.equal(rendered.toString("ascii", 1, 4), "PNG");
  assert.ok(rendered.length > 10000);
  await texture.selectOption("Custom image");
  await p.getByLabel("Upload texture").setInputFiles({
    name: "test.png",
    mimeType: "image/png",
    buffer: rendered,
  });
  await p.getByAltText("Texture tile").waitFor();
  await p.waitForFunction(
    () => document.querySelector('img[alt="Texture tile"]')?.naturalWidth > 0,
  );
  assert.deepEqual(await getFile("Export STL"), plain);
  const partJson = await getFile("Part JSON");
  assert.equal(JSON.parse(partJson).part.values.horn, 29);
  assert.match(
    JSON.parse(partJson).part.textureImage,
    /^data:image\/(webp|png);base64,/,
  );
  assert.equal(JSON.parse(partJson).part.textureAngle, 45);
  await click("Add to assembly");
  await field("Instance x").fill("13");
  await click("Add child");
  await field("Instance z").fill("4");
  await field("Joint position").fill("15");
  await click("Isolate");
  await click("Make independent copy");
  await click("Edit in Parts Designer");
  await field("Outside Ø").fill("13");
  await click("3D assembly");
  if (!(await p.locator(".treeList").isVisible()))
    await p.locator(".assemblyTree > summary").click();
  await p
    .locator(".treeList .partChoice")
    .filter({ hasText: "Long horn" })
    .click();
  await check(".rulerReadout", "Selection");
  const subtree = await getFile("Subassembly JSON");
  assert.equal(JSON.parse(subtree).nodes.length, 2);
  assert.equal(JSON.parse(subtree).nodes[1].displacement, 15);
  await click("Parts designer");
  await p.getByLabel("Import part").setInputFiles({
    name: "Group.json",
    mimeType: "application/json",
    buffer: subtree,
  });
  await field("Instance x").fill("-15");
  await click("Parts designer");
  await choosePart("Spur gear");
  await field("Spur teeth").fill("74");
  checkSolid("Spur", await getFile("Export STL"));
  await choosePart("Tie rod");
  await field("Tie rod").fill("50.4");
  await click("Steering");
  await settled();
  assert.equal(await field("Tie rod").inputValue(), "50.4");
  await click("Servo");
  assert.equal(await field("Horn radius").inputValue(), "23");
  await click("Motor & throttle");
  assert.equal(await field("Spur teeth").inputValue(), "74");
  await click("Suspension");
  await field("Lower arm").fill("45");
  await click("Front right");
  assert.equal(await field("Lower arm").inputValue(), "45");
  await p.getByLabel("Mirror edits across this axle").uncheck();
  await field("Lower arm").fill("47");
  await click("Front left");
  assert.equal(await field("Lower arm").inputValue(), "45");
  await field("Wheel travel").fill("5");
  const csvTravel = await getFile("Travel CSV");
  assert.equal(csvTravel.toString().split("\n").length, 82);
  await p.getByLabel("Suspension view").selectOption("Diagram");
  await click("Cycle travel");
  await wait(300);
  const suspension = p.getByRole("switch", { name: "Suspension", exact: true });
  await suspension.uncheck();
  await check("aside", "Rigid chassis");
  assert.equal(await field("Wheel travel").count(), 0);
  assert.equal(
    await p.getByRole("button", { name: "Pause", exact: true }).count(),
    0,
  );
  await p.getByLabel("Suspension view").selectOption("3D axle");
  await click("Positive full steering");
  await check(".wheelCheck", "fixed brackets");
  assert.ok(!(await p.locator(".wheelCheck").innerText()).includes("wishbone"));
  await suspension.check();
  assert.equal(await field("Wheel travel").inputValue(), "0");
  assert.equal(await field("Lower arm").inputValue(), "45");
  await click("Cycle travel");
  await click("Pause");
  await click("Ride height");
  await click("Wheels off");
  await p.getByLabel("Suspension view").selectOption("Hub close-up");
  await p.getByLabel("Suspension view").selectOption("3D axle");
  await field("Steering input").fill("90");
  await field("Wheel travel").fill("-7");
  await click("Show wheels");
  await click("Ride height");
  await click("Neutral");
  await click("Rear left");
  await p.getByLabel("Motor mounting").selectOption("vertical");
  assert.equal(await field("Motor inclination").inputValue(), "90");
  await field("Motor inclination").fill("60");
  await field("Pinion angle").fill("32");
  await p.getByLabel("Drive motors").selectOption("2");
  await field("Pinion separation").fill("20");
  await check(".rearDrive .errorBox", "Motor cans overlap");
  await field("Pinion separation").fill("150");
  await p.getByLabel("Rear differential").selectOption("open");
  await p.getByText("Output speed test", { exact: true }).click();
  await field("Speed split").fill("40");
  await check(".rearDrive output", "RL 600 · RR 1400 rpm");
  await click("Rear right");
  assert.equal(await field("Motor inclination").inputValue(), "60");
  await p
    .locator(".rearDrive summary")
    .filter({ hasText: "Gear mesh" })
    .click();
  await field("Pinion slide").fill("6");
  await check(".rearDrive .errorBox", "do not overlap");
  await click("Return to mesh");
  assert.equal(await p.locator(".rearDrive .errorBox").count(), 0);
  await click("Motor & throttle");
  await click("Mounted drive");
  await p.locator(".scene canvas, .scene svg").waitFor();
  await click("Gear diagram");
  await click("Suspension");
  await suspension.uncheck();
  await click("Rear right");
  assert.equal(await p.getByLabel("Rear differential").inputValue(), "open");
  await click("Save");
  await p.getByLabel("Profile name").fill("Complete");
  await click("Save profile");
  await check(".toast", "Complete");
  await p.reload();
  await click("Open profile");
  await click("Complete");
  await settled();
  await click("Suspension");
  assert.equal(await suspension.isChecked(), false);
  await suspension.check();
  await click("Front right");
  assert.equal(await field("Lower arm").inputValue(), "47");
  await click("Rear right");
  assert.equal(await field("Pinion angle").inputValue(), "32");
  assert.equal(await field("Pinion separation").inputValue(), "150");
  assert.equal(await field("Motor inclination").inputValue(), "60");
  assert.equal(await p.getByLabel("Rear differential").inputValue(), "open");
  await click("Parts designer");
  await choosePart("Long horn");
  assert.equal(await field("Horn radius").inputValue(), "29");
  assert.equal(await texture.inputValue(), "Custom image");
  assert.equal(await field("Tile width").inputValue(), "7");
  await p.getByAltText("Texture tile").waitFor();
  await click("Remove image");
  assert.equal(await texture.inputValue(), "Plain");
  await choosePart("Servo horn");
  await field("Horn radius").fill("21");
  await choosePart("Tie rod");
  await field("Tie rod").fill("50.25");
  await p.locator("button.primary:enabled").first().waitFor();

  await click("3D assembly");
  assert.equal(await field("Part yaw").inputValue(), "35");
  assert.equal(await field("Wheelbase").inputValue(), "260");
  await click("Body designer");
  assert.equal(await field("Roof height").inputValue(), "122");
  await click("Testing");
  assert.equal(
    await p.getByRole("button", { name: "Onboard camera" }).count(),
    0,
  );
  const course = p.getByLabel("Course", { exact: true });
  const trackSize = p.getByLabel("Track size", { exact: true });
  assert.equal(await course.locator("option").count(), 8);
  await course.selectOption("Speed oval");
  await trackSize.selectOption("16");
  await check(".courseInfo", "2.25 m");
  await trackSize.selectOption("32");
  await check(".courseInfo", "4.50 m");
  await trackSize.selectOption("0");
  await click("Follow car");
  await field("Test throttle").fill("12");
  await click("Start test");
  await p.keyboard.down("KeyA");
  await wait(500);
  await p.keyboard.up("KeyA");
  await click("Pause");
  const driveDownload = p.waitForEvent("download");
  await click("Telemetry CSV");
  const series = (await readFile(await (await driveDownload).path(), "utf8"))
    .split("\n")
    .slice(1)
    .map((row) => row.split(",").map(Number));
  assert.ok(
    series.some((row) => row[3] > 0 && row[5] > 0 && row[4] < 0),
    JSON.stringify(series),
  );
  const [currentSpeed, , , peak] = (
    await p.locator(".metrics").first().locator("b").allTextContents()
  ).map(parseFloat);
  assert.ok(peak >= currentSpeed && peak > 0);
  assert.ok(peak + 0.01 >= Math.max(...series.map((row) => row[3])));
  assert.ok(series.some((row) => Math.abs(row[7]) > 0));
  await click("Reset");
  await click("Full course");
  await p.getByLabel("Course", { exact: true }).selectOption("Slalom");
  await p.setViewportSize({ width: 768, height: 1024 });
  await click("Parts designer");
  const partsView = await p.locator(".workspace").boundingBox();
  for (const selector of [".catalogue", ".inspector"]) {
    const panel = await p.locator(selector).boundingBox();
    assert.ok(
      panel.x >= partsView.x + partsView.width &&
        panel.y + panel.height <= 1024,
    );
  }
  await p.setViewportSize({ width: 390, height: 840 });
  for (const name of [
    "Parts designer",
    "Suspension",
    "Servo",
    "Motor & throttle",
    "3D assembly",
    "Body designer",
    "Testing",
    "Steering",
  ]) {
    await click(name);
    await p.locator("main").waitFor();
    assert.ok(
      await p.evaluate(() => {
        const tab = document
          .querySelector(".labNav [aria-pressed=true]")
          .getBoundingClientRect();
        return (
          tab.left >= 0 &&
          tab.right <= innerWidth &&
          document.documentElement.scrollHeight <= innerHeight &&
          [
            ...document.querySelectorAll(
              "main, main > aside, .workspace > .card",
            ),
          ].every((el) => el.scrollWidth <= el.clientWidth + 1)
        );
      }),
      name,
    );
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      390,
      name,
    );
  }
  await click("Go to settings");
  assert.ok((await p.locator("main > aside").boundingBox()).y < 120);
  await click("Back to preview");
  assert.ok((await p.locator(".mechanism").boundingBox()).y < 120);
  await click("Platform templates");
  await click("Toyota Hiace van");
  await click("1:64");
  await check(".templateSpec", "73.36");
  await click("Create from template");
  await check(".platformButton", "1:64");
  await check(".metrics", "73.36");
  assert.equal(await field("Body width").inputValue(), "26.484");
  checkSolid("Micro shell", await getFile("Export STL"));
  await click("Motor & throttle");
  const motors = p.getByLabel("Motor preset", { exact: true });
  await motors.selectOption("716");
  assert.equal(await field("Motor diameter").inputValue(), "7");
  await field("Throttle").fill("100");
  await check(".metrics", "45,000");
  await p
    .getByLabel("Battery preset", { exact: true })
    .selectOption({ label: "5200 mAh · 60C · 7.4 V" });
  await check(".presetControls", "136 × 46 × 25.5");
  await click("Save");
  await p.getByLabel("Profile name").fill("Template copy");
  await click("Save profile");
  await check(".toast", "Template copy");
  await click("Open profile");
  await click("Drift");
  await click("Open profile");
  await click("Template copy");
  assert.equal(await motors.inputValue(), "716");
  await check(".presetControls", "38.48 Wh");
  await click("3D assembly");
  await click("Platform templates");
  await click("KMB double-decker");
  await click("1:10");
  await check(".templateSpec", "6 wheels");
  await click("Create from template");
  await check(".metrics", "1200.00");
  checkSolid("KMB shell", await getFile("Export STL"));
  for (const [family, leads] of [
    ["RC drift car", 10],
    ["Formula 1", 10],
  ]) {
    await click("Platform templates");
    await click(family);
    await click("Mall kiosk");
    await click(family === "Formula 1" ? "1:18" : "1:16");
    await check(".templateSpec", "370");
    await check(".templateSpec", "Open differential");
    await click("Create from template");
    await check(".kioskPanel", "7.4 V nominal");
    await p.locator(".mountPanel > summary").click();
    await p.getByLabel("Front mount", { exact: true }).selectOption("clips");
    await p.getByLabel("Rear mount", { exact: true }).selectOption("magnets");
    await field("Lift shell").fill("25");
    await check(".mountPanel", "separated");
    await p.getByText("Mount hardware and STL", { exact: true }).click();
    checkSolid("Body support", await getFile("Export support STL"));
    await p.getByLabel("Wiring view").selectOption("video");
    await p.getByLabel("Camera power").selectOption("battery");
    await p.locator(".kioskPanel summary").first().click();
    const routes = JSON.parse(await getFile("Download wiring"));
    assert.equal(routes.length, leads);
    assert.equal(routes.filter((r) => r.from === "Pack branch").length, 2);
    if (family === "Formula 1") {
      await height.fill("3.125");
      await linked.uncheck();
      await field("Rear clearance").fill("4.125");
      await check(".heightReadings", "0.29°");
      await p.locator(".rigidBrackets summary").click();
      await field("Front slot travel").fill("2.5");
      await field("Rear slot travel").fill("3");
      checkSolid("Front plate", await getFile("Export bracket STL"));
      await p.getByLabel("Bracket corner").selectOption("RR");
      await p.getByLabel("Bracket part").selectOption("Rail block");
      checkSolid("Rear block", await getFile("Export bracket STL"));
      await click("Save");
      await p.getByLabel("Profile name").fill("Kiosk copy");
      await click("Save profile");
      await check(".toast", "Kiosk copy");
      await click("Open profile");
      await click("Drift");
      await click("Open profile");
      await click("Kiosk copy");
      assert.equal(await field("Front clearance").inputValue(), "3.125");
      assert.equal(await field("Rear clearance").inputValue(), "4.125");
      await p.locator(".rigidBrackets summary").click();
      assert.equal(await field("Front slot travel").inputValue(), "2.5");
      assert.equal(await field("Rear slot travel").inputValue(), "3");
      await click("Restore template height");
      assert.equal(await height.inputValue(), "2.778");
      assert.equal(await p.getByLabel("Camera power").inputValue(), "battery");
      assert.equal(
        await p.getByLabel("Rear mount", { exact: true }).inputValue(),
        "magnets",
      );
      await click("Testing");
      assert.equal(await field("Forward limit").inputValue(), "6");
      assert.equal(await course.inputValue(), "Mall loop");
      await click("Onboard camera");
      const fpv = p.getByLabel("Onboard camera view");
      await fpv.waitFor();
      const initialFrame = await fpv.screenshot();
      await field("Camera pitch").fill("-14");
      await field("Camera yaw").fill("32");
      await field("Camera roll").fill("8");
      await field("Horizontal FOV").fill("84");
      assert.ok(!initialFrame.equals(await fpv.screenshot()));
      await click("Reset camera angles");
      assert.equal(await field("Camera yaw").inputValue(), "0");
      await course.selectOption("Grand Prix");
      await trackSize.selectOption("6.4");
      await field("Test throttle").fill("80");
      await click("Start test");
      await check(".lapHud", "Lap 1");
      await click("Pause");
      await trackSize.selectOption("12");
      await check(".lapHud", "Grid");
      assert.ok(
        await p.getByRole("button", { name: "Telemetry CSV" }).isDisabled(),
      );
      assert.ok(!initialFrame.equals(await fpv.screenshot()));
      await course.selectOption("Slalom");
      assert.equal(await p.locator(".lapHud").count(), 0);
      await field("Test throttle").fill("18");
      const parked = await fpv.screenshot();
      await click("Start test");
      await wait(500);
      await click("Pause");
      assert.ok(!parked.equals(await fpv.screenshot()));
      await click("Full course");
      assert.equal(await fpv.count(), 0);
      await click("Reset");
      await click("Simulate radio loss");
      await click("Restore radio");
      await p.getByText("Service checks", { exact: true }).click();
      await p.getByLabel("Shell supports and retainers").check();
      assert.equal(
        JSON.parse(await getFile("Download inspection")).manualChecks[1]
          .checked,
        true,
      );
    }
    await click("Suspension");
    assert.ok(await suspension.isDisabled());
    assert.ok(!(await suspension.isChecked()));
    await click("Body designer");
    checkSolid(family + " kiosk shell", await getFile("Export STL"));
    if (family === "Formula 1") {
      const shape = p.getByLabel("Formula body", { exact: true });
      assert.equal(await shape.inputValue(), "Kiosk");
      await check(".rulerReadout", "L 276.44");
      await check(".rulerReadout", "H 55.00");
      await shape.selectOption("GP");
      await check(".metrics", "291.11");
      await check(".rulerReadout", "L 291.11");
      await shape.selectOption("Compact");
      await check(".metrics", "276.44");
      await field("Rear cowl rise").fill("8");
      await check(".rulerReadout", "H 56.33");
      await field("Race number").fill("42");
      await check(".formulaControls", "sampled margin");
      const exported = JSON.parse(await getFile("Assembly record"));
      assert.equal(exported.vehicle.cowlRise, 8);
      assert.equal(exported.vehicle.raceNumber, 42);
      assert.equal(exported.vehicle.formulaStyle, "Compact");
      assert.ok(exported.vehicle.kiosk);
      for (const part of [
        "Centre body",
        "Rear wing",
        "Halo",
        "Camera cradle",
      ]) {
        await p
          .getByLabel("Printable part", { exact: true })
          .selectOption(part);
        checkSolid(part, await getFile("Export STL"));
      }
    }
  }
  await click("Chassis designer");
  const chassis = p.getByLabel("Chassis shape");
  assert.equal(await chassis.inputValue(), "Standard");
  await chassis.selectOption("Trapezium");
  assert.equal(
    await p.getByLabel("Shell adaptation").inputValue(),
    "Adaptive fit",
  );
  await field("Front width").fill("52");
  await check(".deckReport", "Solid centroid");
  await click("Insert after");
  assert.equal(await p.locator(".deckVertex").count(), 6);
  await field("Vertex X").fill("24");
  await click("Undo outline");
  await click("Redo outline");
  assert.equal(await field("Vertex X").inputValue(), "24");
  await p.getByLabel("Corner treatment").selectOption("Round");
  checkSolid("Custom deck", await getFile("Export deck STL"));
  await click("Deck 3D");
  await check(".rulerReadout", "Part");
  await click("Shell fit");
  await check(".rulerReadout", "Shell");
  await click("Save");
  await p.getByLabel("Profile name").fill("Polygon car");
  await click("Save profile");
  await check(".toast", "Polygon car");
  await click("Open profile");
  await click("Drift");
  await click("Open profile");
  await click("Polygon car");
  assert.equal(await chassis.inputValue(), "Custom");
  assert.equal(await p.locator(".deckVertex").count(), 6);
  await click("Edit body");
  checkSolid("Adaptive shell", await getFile("Export STL"));
  await p.locator(".designConstraints summary").click();
  await p.getByLabel("Shell adaptation").selectOption("Follow chassis");
  await click("3D assembly");
  await p.locator(".designConstraints summary").click();
  assert.equal(
    await p.getByLabel("Shell adaptation").inputValue(),
    "Follow chassis",
  );
  checkSolid("Assembly deck", await getFile("Export STL"));
  for (const [name, data] of meshes) checkSolid(name, data);

  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  assert.deepEqual(failures, []);
  console.log("Passed offline browser checks.");
} finally {
  if (browser) await browser.close();
  server.kill();
  await rm(dir, { recursive: true, force: true });
}
