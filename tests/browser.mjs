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
  await field("Wheelbase").fill("260");
  await click("Top");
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
  await field("Part yaw").fill("35");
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
  await field("Overhang").fill("30");
  assert.ok(await p.getByRole("button", { name: "Export STL" }).isDisabled());
  await field("Overhang").fill("58");
  await field("Roof height").fill("122");
  await click("Paint #228d80");
  await click("Save");
  await p.getByLabel("Profile name").fill("Complete");
  await click("Save profile");
  await check(".toast", "Complete");
  await p.reload();
  await click("Open profile");
  await click("Complete");
  await settled();
  await click("3D assembly");
  assert.equal(await field("Part yaw").inputValue(), "35");
  assert.equal(await field("Wheelbase").inputValue(), "260");
  await click("Body designer");
  assert.equal(await field("Roof height").inputValue(), "122");
  await click("Testing");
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
  await p.setViewportSize({ width: 390, height: 840 });
  for (const name of [
    "Servo",
    "Motor & throttle",
    "3D assembly",
    "Body designer",
    "Testing",
    "Steering",
  ]) {
    await click(name);
    await p.locator("main").waitFor();
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      390,
      name,
    );
  }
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

// A closed, consistently oriented binary STL has a reverse edge for every
// triangle edge, no zero-area faces and positive signed volume.
function checkSolid(name, data) {
  const count = data.readUInt32LE(80);
  assert.equal(data.length, 84 + 50 * count);
  const edges = new Set();
  let volume = 0;
  for (let i = 0; i < count; i++) {
    const [a, b, c] = [0, 1, 2].map((j) =>
      [0, 1, 2].map((k) => data.readFloatLE(96 + 50 * i + 12 * j + 4 * k)),
    );
    const cross = (u, v) => [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ];
    const normal = cross(
      b.map((v, j) => v - a[j]),
      c.map((v, j) => v - a[j]),
    );
    assert.ok(Math.hypot(...normal) > 1e-8, name + " degenerate face " + i);
    volume += normal.reduce((sum, x, k) => sum + x * a[k], 0) / 6;
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const edge = p + "|" + q;
      assert.ok(!edges.has(edge), name + " repeated edge " + edge);
      edges.add(edge);
    }
  }
  for (const edge of edges)
    assert.ok(
      edges.has(edge.split("|").reverse().join("|")),
      name + " unmatched edge " + edge,
    );
  assert.ok(volume > 0, name + " reversed solid");
}
