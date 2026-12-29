import { createServer } from "vite";
import {
  Mesh,
  Vector3,
  Box3,
  Triangle,
  PerspectiveCamera,
  Group,
  BoxGeometry,
} from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { checkSolid } from "../tests/solid.mjs";
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
  optimizeDeps: { noDiscovery: true },
});
try {
  const { definition, builtIns, emptyWorkshop, count } =
    await server.ssrLoadModule("/src/parts.ts");
  const { bracket, bracketSTL } =
    await server.ssrLoadModule("/src/brackets.ts");
  const { defaults, drive, deckPose } =
    await server.ssrLoadModule("/src/vehicle.ts");
  const { geometry, extent } = await server.ssrLoadModule(
    "/src/componentGeometry.ts",
  );
  const { linkage, nominal } = await server.ssrLoadModule("/src/suspension.ts");
  const { hubFrame } = await server.ssrLoadModule("/src/hub.ts");
  const { outputSpeeds } = await server.ssrLoadModule("/src/transmission.ts");
  const { bench, screwTipHeight } = await server.ssrLoadModule("/src/bench.ts");
  const { buildCar } = await server.ssrLoadModule("/src/CarScene.tsx");
  const { measure } = await server.ssrLoadModule("/src/Rulers.tsx");
  {
    const root = new Group(),
      assembly = new Group();
    root.add(assembly, new Mesh(new BoxGeometry(100, 100, 100)));
    const part = new Mesh(new BoxGeometry(4, 12, 6));
    part.userData.highlighted = true;
    const child = part.clone(),
      hidden = part.clone();
    child.position.x = 10;
    hidden.position.x = 200;
    hidden.visible = false;
    assembly.add(part, child, hidden);
    assembly.rotation.z = Math.PI / 2;
    assembly.scale.z = 2;
    root.updateMatrixWorld(true);
    const selection = measure(root, "Selection");
    const size = () => selection().getSize(new Vector3());
    assert.ok(size().distanceTo(new Vector3(12, 14, 12)) < 1e-6);
    child.position.x = 5;
    root.updateMatrixWorld(true);
    assert.ok(size().distanceTo(new Vector3(12, 9, 12)) < 1e-6);
    assert.equal(measure(root, "Shell")(), null);
  }
  const { browserSweep } = await server.ssrLoadModule(
    "/src/browserGeometry.ts",
  );
  const { crossesBand } = await server.ssrLoadModule("/src/wheelContact.ts");
  const drift = JSON.parse(await readFile("../profiles/Drift.json", "utf8"));
  const lab = {
    rows: [],
    workshop: emptyWorkshop,
    v: defaults,
    g: drift.A,
  };
  for (const name of builtIns) {
    const part = definition(lab, name);
    const geo = geometry(part);
    assert.ok(extent(geo).volume > 0);
    const data = new STLExporter().parse(new Mesh(geo), { binary: true });
    checkSolid(name, Buffer.from(data.buffer));
    geo.dispose();
  }
  const { platform, styles, scales, packs, motorPreset } =
    await server.ssrLoadModule("/src/presets.ts");
  const { servo, specs } = await server.ssrLoadModule("/src/vehicle.ts");
  const { schedule, harness } = await server.ssrLoadModule("/src/kiosk.ts");
  const { makeKit, supportSTL } = await server.ssrLoadModule("/src/mounts.ts");
  const { formulaFit } = await server.ssrLoadModule("/src/formulaFit.ts");
  const {
    options: formulaOptions,
    printableFormula,
    panels,
  } = await server.ssrLoadModule("/src/formulaParts.ts");
  const { bodyLength, formulaPreset } =
    await server.ssrLoadModule("/src/formula.ts");
  const { step, start } = await server.ssrLoadModule("/src/TestingLab.tsx");
  const {
    courseFit,
    makeCourse,
    recommendCourse,
    racingCourses,
    practiceCourses,
    updateLap,
    trackWidths,
  } = await server.ssrLoadModule("/src/course.ts");
  for (const name of racingCourses) {
    for (const width of [3.2, 16, 96]) {
      const course = makeCourse(name, width);
      const { path, scale } = course;
      const state = start(course);
      const { lap } = state;
      let time = 0;
      const visit = (x, y) =>
        updateLap(lap, course, x * scale, y * scale, ++time);
      const [lineX, lineY] = path.points[0];
      const cross = () => {
        visit(lineX - 0.1, lineY);
        visit(lineX + 0.1, lineY);
      };
      const complete = () => {
        for (const { sx, sy, dx, dy, distance } of path.segments) {
          const n = Math.ceil(distance * 5);
          for (let i = 0; i < n; i++) {
            visit(sx + (dx * i) / n, sy + (dy * i) / n);
            assert.ok(!lap.offTrack, name);
          }
        }
        visit(lineX + 0.1, lineY);
      };
      updateLap(lap, course, state.x, state.y, ++time);
      assert.ok(!lap.offTrack && !lap.started, name);
      cross();
      assert.ok(lap.started, name);
      cross();
      assert.equal(lap.laps, 0, name + " reversing");
      const first = lap.started;
      complete();
      assert.equal(lap.laps, 1, name);
      assert.equal(lap.best, time - first, name);
      const best = lap.best;
      visit(lineX, lineY + course.circuit.lane);
      assert.ok(lap.offTrack && lap.invalid, name);
      complete();
      assert.equal(lap.laps, 1, name + " leaving the lane");
      assert.ok(!lap.invalid, name);
      time += 5;
      complete();
      assert.equal(lap.laps, 2, name);
      assert.ok(lap.last > lap.best && lap.best === best, name);
    }
  }
  const profiles = [];
  for (const style of styles)
    for (const scale of scales(style))
      for (const kiosk of scale <= 18 && ["Drift", "Formula 1"].includes(style)
        ? [false, true]
        : [false]) {
        const profile = platform(style, scale, kiosk);
        profiles.push(profile);
        for (const [k, rule] of Object.entries(specs)) {
          const value = profile.vehicle[k];
          if ("minimum" in rule)
            assert.ok(
              value >= rule.minimum && value <= rule.maximum,
              style + " 1:" + scale + " " + k + " " + value,
            );
        }
        const v = profile.vehicle;
        const name = (kiosk ? "Kiosk " : "") + style + " 1:" + scale;
        const model = {
          ...lab,
          v,
          g: profile.A,
          workshop: profile.workshop,
          command: 0,
          travel: { FL: 0, FR: 0, RL: 0, RR: 0 },
          rows: browserSweep(profile.A),
        };
        for (const layout of [...racingCourses, ...practiceCourses]) {
          const fit = courseFit(model, layout);
          assert.ok(
            trackWidths.includes(fit.recommended) &&
              fit.recommended >= fit.minWidth,
            name + " " + layout,
          );
          const course = makeCourse(layout, fit.recommended);
          const state = start(course);
          assert.ok(
            !step(state, model, new Set(["ArrowUp"])),
            name + " " + layout,
          );
          assert.ok(!state.lap.offTrack, name + " " + layout);
          state.x = 7.76 * course.scale;
          assert.match(
            step(state, model, new Set(["ArrowUp"])),
            /boundary/,
            name + " " + layout,
          );
        }
        if (kiosk) {
          assert.equal(recommendCourse(model), "Mall loop");
          const lower = courseFit(
            { ...model, v: { ...v, speedLimit: 1 } },
            "Mall loop",
          );
          assert.ok(lower.speed <= 1 / 3.6);
        }
        if (style === "Formula 1" && !kiosk && scale === 10) {
          const normal = courseFit(model, "Grand Prix");
          const slower = courseFit(
            { ...model, v: { ...v, reduction: v.reduction * 3 } },
            "Grand Prix",
          );
          assert.ok(normal.recommended > slower.recommended);
          const slick = courseFit(
            { ...model, v: { ...v, grip: 0.4 } },
            "Grand Prix",
          );
          assert.ok(slick.recommended > normal.recommended);
        }
        const supports = makeKit(model);
        assert.equal(deckPose(v).rear, v.clearance);
        if (kiosk || (style === "Drift" && scale === 10)) {
          for (const rise of [-1, 1]) {
            const carV = { ...v, rearClearance: v.clearance + rise };
            const tilted = { ...model, v: carV, command: rise * 100 };
            const pose = deckPose(carV);
            const near = (a, b) =>
              assert.ok(Math.abs(a - b) < 1e-4, name + " " + a + " vs " + b);
            near(pose.at(-v.wheelbase, 0), carV.rearClearance);
            near(pose.rake, (Math.atan(rise / v.wheelbase) * 180) / Math.PI);
            const kit = makeKit(tilted);
            assert.equal(kit.heights.length, 2, name);
            for (const part of kit.pieces) {
              if (part.name.endsWith("bridge")) {
                checkSolid(part.name, Buffer.from(supportSTL(part)));
                const pos = part.geo.attributes.position;
                const distances = Array.from(
                  { length: pos.count },
                  (_, i) =>
                    pos.getZ(i) -
                    pose.at(pos.getY(i), v.thickness + 50 / scale),
                );
                near(Math.min(...distances), 0);
                assert.ok(
                  distances.filter((d) => Math.abs(d) < 1e-4).length >= 8,
                  name + " rail contacts",
                );
              }
              part.geo.dispose();
            }
            const { car, inspections } = buildCar(
              { lab: tilted, body: false, hardware: true, explode: 0 },
              new Map(),
            );
            car.updateMatrixWorld(true);
            const plate = car.children.find((o) => o.userData.part === "deck");
            near(plate.rotation.x, pose.angle);
            const tip = Math.min(
              ...car.children
                .filter((o) => o.userData.part === "screw")
                .map((o) => new Box3().setFromObject(o, true).min.z),
            );
            near(tip, screwTipHeight(tilted));
            const pack = car.children.find(
              (o) => o.userData.part === "battery",
            );
            near(
              pack.getWorldPosition(new Vector3()).z,
              pose.point(v.packY, v.clearance + v.thickness + v.packH / 2).z,
            );
            if (kiosk) {
              const leads = harness(tilted);
              const battery = leads.find((w) => w.to === "ESC input").curve
                .points[0];
              near(
                battery.z,
                pose.point(
                  v.packY + v.packL * 0.4,
                  v.clearance + v.thickness + v.packH,
                ).z,
              );
              const camera = leads
                .find((w) => w.to === "Roof camera")
                .curve.points.at(-1);
              near(camera.z, v.roof + 40 / scale);
            }
            assert.ok(
              inspections.every((i) => !i.problem && i.contacts.length === 0),
            );
            const brackets = car.children.filter((o) => o.userData.bracket);
            assert.equal(brackets.length, kiosk ? 8 : 0);
            if (kiosk)
              for (const corner of ["FL", "FR", "RL", "RR"]) {
                const b = bracket(tilted, corner);
                assert.equal(b.issue, "");
                for (const kind of ["Slotted plate", "Rail block"]) {
                  checkSolid(
                    name + " " + corner + " " + kind,
                    Buffer.from(bracketSTL(tilted, corner, kind)),
                  );
                  const mesh = brackets.find(
                    (o) => o.userData.bracket === corner + " " + kind,
                  );
                  const box = new Box3().setFromObject(mesh);
                  near(
                    box.min.z,
                    kind === "Slotted plate"
                      ? b.bottom
                      : b.seat - Math.abs(pose.slope) * b.half,
                  );
                }
              }
            car.traverse((o) => {
              if (o.isMesh) {
                o.geometry.dispose();
                for (const m of [o.material].flat()) m.dispose();
              }
            });
          }
        }
        if (kiosk && style === "Drift" && scale === 16) {
          const mixed = {
            ...model,
            v: {
              ...v,
              frontMount: "clips",
              rearMount: "magnets",
              magnetShape: "square",
              magnetTarget: "magnet",
            },
          };
          const kit = makeKit(mixed);
          assert.deepEqual(kit.warnings, []);
          for (const part of kit.pieces)
            if (part.print)
              checkSolid(part.name, Buffer.from(supportSTL(part)));
          const drilled = geometry(definition(mixed, "shell"));
          checkSolid(
            "mixed shell",
            Buffer.from(
              new STLExporter().parse(new Mesh(drilled), { binary: true })
                .buffer,
            ),
          );
          assert.ok(
            makeKit({ ...model, v: { ...v, frontSpan: 2 } }).warnings.length,
          );
          assert.ok(
            makeKit({ ...model, v: { ...v, frontDrop: 35 } }).warnings.length,
          );
          assert.ok(
            makeKit({
              ...model,
              v: { ...v, vtxX: v.deck / 2 - 2.5, vtxY: -v.wheelbase * 0.32 },
            }).warnings.some((w) => w.includes("OpenIPC")),
          );
        }
        assert.deepEqual(supports.warnings, [], name);
        assert.equal(supports.heights.length, 2, name);
        assert.notEqual(v.motorCode, "Brushless");
        if (kiosk) {
          assert.equal(v.motorCode, scale === 10 ? "540" : "370");
          const state = start();
          for (let i = 0; i < 180; i++)
            assert.ok(!step(state, model, new Set(["ArrowUp"])));
          assert.ok(state.vx > 0.5 && state.vx * 3.6 <= v.speedLimit);
          for (let i = 0; i < 160; i++)
            step(state, model, new Set(["ArrowUp"]), true);
          assert.ok(Math.abs(state.vx) < 0.001);
          for (let i = 0; i < 120; i++)
            step(state, model, new Set(["ArrowDown"]));
          assert.ok(state.vx < 0 && -state.vx * 3.6 <= v.reverseLimit);
        }
        for (const p of supports.pieces) {
          if (p.print)
            checkSolid(name + " " + p.name, Buffer.from(supportSTL(p)));
          p.geo.dispose();
        }
        if (kiosk) {
          assert.equal(v.differential, "open");
          assert.equal(profile.workshop.suspension, false);
          assert.deepEqual(
            [v.packForm, v.batteryType, v.series, v.volts],
            [scale === 18 ? "Pouch" : "18650", "LiPo", 2, 7.4],
          );
          const leads = schedule(model);
          assert.equal(leads.filter((w) => w.to === "Motor 1").length, 2);
          assert.equal(leads.filter((w) => w.to === "Servo").length, 3);
          assert.equal(leads.filter((w) => w.to === "ESC input").length, 2);
          assert.equal(
            leads.filter((w) => w.from === "ESC switched VBAT").length,
            2,
          );
          assert.equal(leads.filter((w) => w.to === "Roof camera").length, 1);
          assert.ok(leads.every((w) => w.routeMm > 0));
          const branch = schedule({
            ...model,
            v: { ...v, cameraFeed: "battery" },
          });
          assert.equal(
            branch.filter((w) => w.from === "Pack branch").length,
            2,
          );
          assert.ok(!branch.some((w) => w.from === "ESC switched VBAT"));
          const bad = bench({
            ...model,
            v: { ...v, volts: 3.7, vtxX: v.escX, vtxY: v.escY },
          });
          for (const label of [
            "OpenIPC supply",
            "ESC placement",
            "OpenIPC placement",
          ])
            assert.ok(bad.some((c) => c.label === label && !c.pass));
        }
        for (const id of ["A", "B"]) {
          const g = profile[id],
            rows = browserSweep(g);
          const neutral = servo(v, g, 0, rows);
          assert.ok(!neutral.error, name + " " + neutral.error);
          assert.ok(Math.abs(neutral.rack) < 0.001, name);
        }
        assert.deepEqual(
          bench(model).filter((c) => !c.pass),
          [],
          name,
        );
        for (const key of [
          "deck",
          "shell",
          "horn",
          "link",
          "tyre",
          "pinion",
          "spur",
        ]) {
          const geo = geometry(definition(model, key)),
            { size } = extent(geo);
          if (key === "shell") {
            assert.ok(
              Math.abs(size.y - bodyLength(v)) < 0.01,
              name + " length",
            );
            assert.ok(
              Math.abs(geo.boundingBox.max.z - v.roof - v.cowlRise) < 0.05,
              name + " roof " + geo.boundingBox.max.z,
            );
          }
          const stl = new STLExporter().parse(new Mesh(geo), { binary: true });
          checkSolid(name + " " + key, Buffer.from(stl.buffer));
          geo.dispose();
        }
        const { bump, droop } = profile.workshop.corners.FL;
        const travelCases =
          style === "Formula 1" && !kiosk ? [0, bump, -droop] : [0];
        const bodies =
          style === "Formula 1"
            ? specs.formulaStyle.enum.map((f) => ({
                ...v,
                ...formulaPreset(f, scale),
              }))
            : [v];
        for (const body of bodies) {
          if (style === "Formula 1") {
            const variant = { ...model, v: body };
            assert.ok(formulaFit(variant).pass, name + " " + body.formulaStyle);
            assert.ok(
              !formulaFit({ ...variant, v: { ...body, motorL: 95 } }).pass,
            );
            assert.ok(
              !formulaFit({
                ...variant,
                v: { ...body, gearClock: 90, motorD: 65 },
              }).pass,
            );
            if (kiosk)
              assert.ok(
                !formulaFit({ ...variant, v: { ...body, escX: 97 } }).pass,
              );
            if (scale === 16 && body.formulaStyle !== "GP")
              assert.equal(bodyLength(body), 311);
            const shell = geometry(definition(variant, "shell"));
            const total = extent(shell).volume;
            let pieces = 0;
            for (const part of ["Body shell", ...formulaOptions(body)]) {
              const geo =
                part === "Body shell" ? shell : printableFormula(variant, part);
              if (panels.includes(part)) pieces += extent(geo).volume;
              checkSolid(
                name + " " + body.formulaStyle + " " + part,
                Buffer.from(supportSTL({ geo })),
              );
              geo.dispose();
            }
            assert.ok(
              Math.abs(pieces - total) < total * 0.0001,
              name + " panel volume",
            );
          }
          for (const height of travelCases)
            for (const command of [0, -100, 100]) {
              const { car, inspections } = buildCar(
                {
                  lab: {
                    ...model,
                    v: body,
                    command,
                    travel: { FL: height, FR: height, RL: height, RR: height },
                  },
                  body: true,
                  opacity: 1,
                  hardware: true,
                  explode: 0,
                  selected: -1,
                },
                new Map(),
              );
              assert.equal(inspections.length, 2);
              if (!command && !height) {
                car.updateMatrixWorld(true);
                const bottom = (part) => {
                  const mesh = car.children.find(
                    (o) => o.userData.part === part,
                  );
                  return new Box3().setFromObject(mesh).min.z;
                };
                assert.ok(Math.abs(bottom("deck") - v.clearance) < 1e-5, name);
                assert.ok(
                  Math.abs(bottom("screw") - screwTipHeight(model)) < 1e-5,
                  name,
                );
              }
              for (const c of inspections) {
                assert.ok(!c.problem, name + " " + c.problem);
                assert.deepEqual(
                  c.contacts,
                  [],
                  name + " " + command + " " + c.corner,
                );
              }
              if (style === "Formula 1" || kiosk) {
                car.updateMatrixWorld(true);
                const skin = car.children.find(
                  (o) =>
                    o.userData.part === "shell" && Array.isArray(o.material),
                );
                const geo = skin.geometry;
                const shellSize = measure(car, "Shell")().getSize(
                  new Vector3(),
                );
                assert.ok(
                  Math.abs(shellSize.y - bodyLength(body)) < 0.01,
                  name + " shell ruler",
                );
                assert.ok(
                  Math.abs(
                    shellSize.z - (body.roof + body.cowlRise - body.sill),
                  ) < 0.05,
                  name + " height ruler " + shellSize.z,
                );
                const triangles = [];
                for (
                  let i = 0;
                  i < (geo.index?.count ?? geo.attributes.position.count);
                  i += 3
                ) {
                  const vertex = (j) =>
                    new Vector3()
                      .fromBufferAttribute(
                        geo.attributes.position,
                        geo.index ? geo.index.getX(j) : j,
                      )
                      .applyMatrix4(skin.matrixWorld);
                  triangles.push(
                    new Triangle(vertex(i), vertex(i + 1), vertex(i + 2)),
                  );
                }
                // Test in each part's local frame so turned wheels don't acquire
                // huge axis-aligned bounds. Use individual rings for bent tubes.
                const bounds = triangles.map((t) =>
                  new Box3().setFromPoints([t.a, t.b, t.c]),
                );
                car.traverse((o) => {
                  const key = o.userData.part;
                  if (!o.isMesh || ["shell", "camera"].includes(key)) return;
                  if (
                    command &&
                    ![
                      "tyre",
                      "knuckle",
                      "arm",
                      "tie",
                      "rack",
                      "link",
                      "horn",
                    ].includes(key)
                  )
                    return;
                  const geo = o.geometry;
                  geo.computeBoundingBox();
                  const world = geo.boundingBox
                    .clone()
                    .applyMatrix4(o.matrixWorld);
                  const inv = o.matrixWorld.clone().invert();
                  const local = triangles
                    .filter((_, i) => world.intersectsBox(bounds[i]))
                    .map(
                      (t) =>
                        new Triangle(
                          ...[t.a, t.b, t.c].map((p) =>
                            p.clone().applyMatrix4(inv),
                          ),
                        ),
                    );
                  if (!local.some((t) => geo.boundingBox.intersectsTriangle(t)))
                    return;
                  if (geo.type === "TubeGeometry") {
                    const n = geo.parameters.radialSegments + 1,
                      points = geo.attributes.position;
                    for (let i = 0; i < points.count - n; i += n) {
                      const box = new Box3();
                      for (let j = 0; j < 2 * n; j++)
                        box.expandByPoint(
                          new Vector3().fromBufferAttribute(points, i + j),
                        );
                      assert.ok(
                        !local.some((t) => box.intersectsTriangle(t)),
                        name + " shell / " + (o.userData.harness ?? key),
                      );
                    }
                  } else
                    assert.fail(
                      name +
                        " shell / " +
                        key +
                        " at " +
                        command +
                        "% · travel " +
                        height +
                        " mm · " +
                        world.min.toArray().join(","),
                    );
                });
              }
              let wheels = 0;
              car.traverse((obj) => {
                if (obj.isMesh) {
                  if (
                    obj.userData.part === "tyre" &&
                    obj.geometry.userData.primary
                  )
                    wheels++;
                  assert.ok(
                    obj.geometry
                      .getAttribute("position")
                      .array.every(Number.isFinite),
                    name + " " + obj.userData.part,
                  );
                  obj.geometry.dispose();
                  for (const m of [obj.material].flat()) m.dispose();
                }
              });
              assert.equal(wheels, style === "KMB" ? 6 : 4, name);
            }
        }
      }
  assert.equal(profiles.length, 29);
  for (const motorCode of specs.motorCode.enum) {
    const v = { ...defaults, ...motorPreset(motorCode) };
    v.volts = v.ratedV;
    assert.ok(Math.abs(drive(v, drift.A, 100).rpm - v.ratedRPM) < 0.001);
  }
  assert.ok(
    packs.some(
      ({ values: p }) =>
        p.discharge === 60 && p.capacity === 5200 && p.packH === 25.5,
    ),
  );
  // A triangle can pass through a hollow wheel with every vertex outside.
  const band = { from: -1, to: 1, inner: 19, outer: 21 };
  const crosses = (x, y, z) =>
    crossesBand(
      new Vector3(x, y, z),
      new Vector3(x, -y, z),
      new Vector3(x + 1, y, z + 0.2),
      band,
    );
  assert.ok(crosses(0, 30, 0));
  assert.ok(!crosses(2, 30, 0));
  assert.ok(!crosses(0, 5, 0));
  assert.ok(!crosses(0, 30, 22));
  assert.ok(
    crossesBand(
      new Vector3(-4, 20, 0),
      new Vector3(4, 20, 0),
      new Vector3(4, 25, 0),
      band,
    ),
  );
  function front(
    command,
    t = 0,
    g = drift.A,
    rows = browserSweep(g),
    v = defaults,
  ) {
    const { car, inspections } = buildCar(
      {
        lab: {
          ...lab,
          v,
          g,
          rows,
          command,
          travel: { FL: t, FR: t, RL: 0, RR: 0 },
        },
        body: false,
        hardware: true,
        explode: 0,
        wheelsOff: true,
        axleView: "F",
      },
      new Map(),
    );
    car.traverse((m) => {
      if (m.isMesh) {
        m.material.dispose();
        m.geometry.dispose();
      }
    });
    return inspections;
  }
  const { SurfaceMaps } = await server.ssrLoadModule("/src/surfaces.ts");
  const maps = new SurfaceMaps(
    () => {},
    () => assert.fail("texture load failed"),
  );
  const tyre = { ...definition(lab, "tyre"), texture: "Rubber" };
  const rigid = {
    ...lab,
    command: 100,
    rows: browserSweep(lab.g),
    workshop: { ...emptyWorkshop, suspension: false, library: { tyre } },
    travel: { FL: 10, FR: -5, RL: 10, RR: 10 },
  };
  assert.equal(count(rigid, "FLlower"), 0);
  assert.equal(count(rigid, "RLshock"), 0);
  assert.equal(
    count(
      {
        ...rigid,
        workshop: { ...rigid.workshop, placements: [{ part: "FLupper" }] },
      },
      "FLupper",
    ),
    1,
  );
  assert.ok(!bench(rigid).some((t) => t.label === "Wishbone travel"));
  const screw = definition(rigid, "screw");
  screw.values.length = rigid.v.clearance + rigid.v.thickness;
  const flush = {
    ...rigid,
    workshop: { ...rigid.workshop, library: { screw } },
  };
  assert.equal(screwTipHeight(flush), 0);
  assert.equal(
    bench(flush).find((t) => t.label === "Deck screws / ground").pass,
    false,
  );
  const fixed = buildCar(
    { lab: rigid, body: false, hardware: true, explode: 0 },
    new Map(),
    false,
    maps,
  );
  let rubber = 0,
    plainRims = 0;
  fixed.car.traverse((m) => {
    if (!m.isMesh) return;
    assert.ok(!/^(FL|RL)(upper|lower|shock)$/.test(m.userData.part));
    if (m.userData.part === "tyre") {
      if (m.material.map) {
        rubber++;
        assert.equal(m.material.map, maps.get(tyre));
        assert.ok(m.geometry.attributes.uv.array.every(Number.isFinite));
        assert.ok(Math.abs(m.parent.position.z - lab.g.diameter / 2) < 1e-8);
      } else plainRims++;
    }
    m.geometry.dispose();
    m.material.dispose();
  });
  assert.equal(rubber, 4);
  assert.ok(plainRims > 0);
  assert.ok(
    fixed.inspections.every((c) =>
      c.contacts.some((h) => h.part === "Steering arm"),
    ),
  );
  maps.dispose();
  const parts = (c) => c.contacts.map((h) => h.part);
  const neutral = front(0);
  assert.deepEqual(
    neutral.map((c) => c.corner),
    ["FL", "FR"],
  );
  for (const c of neutral)
    assert.deepEqual(parts(c), ["Steering arm", "Tie rod"]);
  const positive = front(100);
  for (const c of positive) {
    assert.ok(parts(c).includes("Upper wishbone"));
    assert.ok(!parts(c).includes("Lower wishbone"));
  }
  assert.ok(parts(positive[1]).includes("Damper"));
  assert.ok(!parts(positive[0]).includes("Damper"));
  for (const c of front(-100))
    for (const arm of ["Lower wishbone", "Upper wishbone"])
      assert.ok(c.contacts.find((h) => h.part === arm).zones.includes("rim"));
  assert.ok(parts(front(100, 12)[0]).includes("Lower wishbone"));
  assert.ok(
    front(-100, 0, drift.B).every((c) => c.problem?.includes("Rack demand")),
  );
  for (const c of front(100, 0, { ...drift.A, offset: 18 }))
    assert.ok(!c.problem && !c.contacts.length);
  // Optional longer reproduction of the Drift study in docs/LABS.md.
  if (process.argv.includes("--front")) {
    for (const setup of ["A", "B"])
      for (const inset of [0, 10]) {
        const base = drift[setup];
        const g = {
          ...base,
          offset: base.offset + inset,
          pivot: base.pivot - inset,
          rack: base.rack - inset,
        };
        const rows = browserSweep(g);
        let clipped = 0,
          solved = 0,
          contacts = 0;
        function sample(command, travel, v = defaults) {
          const wheels = front(command, travel, g, rows, v);
          if (wheels.some((w) => w.problem)) {
            assert.ok(
              setup === "B" &&
                command === -100 &&
                wheels.every((w) => w.problem?.includes("Rack demand")),
            );
            clipped++;
            return;
          }
          solved++;
          if (wheels.some((w) => w.contacts.length)) contacts++;
        }
        for (let command = -95; command <= 95; command += 5)
          for (const t of [-nominal.droop, 0, nominal.bump]) sample(command, t);
        for (let t = -nominal.droop; t <= nominal.bump; t++) {
          sample(-100, t);
          sample(100, t);
          // Centre an ideal actuator at each stop to test direct rack
          // displacement independently of the configured servo travel.
          for (const d of [g.low, g.high])
            sample(0, t, {
              ...defaults,
              trim: 0,
              servoX: d - defaults.link,
              servoY: g.rackY - defaults.horn,
            });
        }
        const gap = Math.min(...rows.map((r) => r.gap));
        console.log(
          `Drift ${setup}, offset ${g.offset} mm. ${contacts}/${solved} poses with contact, ${clipped} unreachable. Minimum rail gap ${gap.toFixed(2)} mm.`,
        );
        assert.equal(solved, setup === "A" ? 205 : 183);
        assert.equal(contacts, inset ? 0 : solved);
      }
  }
  const near = (a, b) =>
    assert.ok(Math.abs(a - b) < 1e-7, a + " differs from " + b);
  const distance = ([x, y], [a, b]) => Math.hypot(x - a, y - b);
  for (const s of [
    nominal,
    { ...nominal, camber: 4, rise: -6, upperRise: 3, upper: 42 },
  ]) {
    const rest = linkage(s, 0);
    near(rest.camber, s.camber);
    near(rest.dx, 0);
    near(rest.dz, 0);
    for (let i = -s.droop; i <= s.bump; i += 0.25) {
      const k = linkage(s, i);
      assert.equal(k.invalid, false);
      near(distance(k.l, k.bottom), s.lower);
      near(distance(k.top, k.high), s.upper);
      near(distance(k.bottom, k.high), s.upright);
      for (const sign of [-1, 1])
        for (const angle of [-69, 0, 69]) {
          const { point, joint } = hubFrame(
            { ...s, toe: 3 },
            i,
            sign,
            angle,
            sign * 75,
            0,
            30,
          );
          near(point(0, -s.upright / 2).distanceTo(joint(k.bottom)), 0);
          near(point(0, s.upright / 2).distanceTo(joint(k.high)), 0);
          const spindle = point(lab.g.offset).sub(point(0));
          near(spindle.length(), lab.g.offset);
          near(spindle.dot(joint(k.high).sub(joint(k.bottom))), 0);
          near(
            point(-6).sub(point(0)).normalize().dot(spindle.normalize()),
            -1,
          );
        }
      near(distance(k.l, k.pickup), (s.lower * s.shock) / 100);
    }
  }
  assert.equal(linkage(nominal, 60).invalid, true);
  for (const mount of ["right", "left", "bevel"])
    for (const motorTilt of [-90, 0, 35, 90, 180])
      for (const gearClock of [-170, 0, 80]) {
        const v = {
          ...defaults,
          mount,
          motorTilt,
          gearClock,
          pinionShift: 1.5,
          driveX: 5,
        };
        const d = drive(v, lab.g, 50);
        assert.ok(d.valid);
        const delta = d.pinion.map((x, i) => x - d.spur[i]);
        near(Math.hypot(...d.axis), 1);
        near(
          delta.reduce((sum, x, i) => sum + x * d.axis[i], 0),
          v.pinionShift,
        );
        near(
          Math.hypot(...delta.map((x, i) => x - d.axis[i] * v.pinionShift)),
          d.centres,
        );
        if (mount === "right") assert.ok(d.right[0] > d.spur[0]);
        if (mount === "left") assert.ok(d.left[0] < d.spur[0]);
        if (mount === "bevel" && motorTilt === 90)
          near(d.motorEnd[2] - d.face[2], v.motorL);
      }
  for (const patch of [
    { centreTrim: -1 },
    { centreTrim: 1 },
    { pinionShift: 4 },
    { module: 0.2, motorZ: 25 },
  ])
    assert.equal(drive({ ...defaults, ...patch }, lab.g, 100).valid, false);
  assert.ok(
    drive({ ...defaults, pinionShift: 4 }, lab.g, 100, {
      library: { spur: { values: { face: 6 } } },
    }).valid,
  );
  assert.deepEqual(outputSpeeds(defaults, 1000, 40), {
    left: 1000,
    right: 1000,
  });
  assert.deepEqual(
    outputSpeeds({ ...defaults, differential: "open" }, 1000, 40),
    { left: 600, right: 1400 },
  );
  const two = { ...defaults, motorCount: 2 };
  const twin = drive(two, lab.g, 100);
  assert.equal(count({ ...lab, v: two }, "motor"), 2);
  assert.equal(count({ ...lab, v: two }, "pinion"), 2);
  assert.equal(count({ ...lab, v: two }, "spur"), 1);
  assert.equal(twin.valid, true);
  assert.equal(twin.motors.length, 2);
  near(twin.motors[0].across, -twin.motors[1].across);
  near(twin.speed, drive(defaults, lab.g, 100).speed);
  assert.equal(drive({ ...two, motorSpread: 10 }, lab.g, 100).valid, false);
  // Motion is shaft-local and reversible even with a non-horizontal mounting.
  for (const v of [
    defaults,
    { ...two, mount: "left" },
    { ...defaults, mount: "bevel", motorTilt: 90 },
  ]) {
    const { car, advanceDrive } = buildCar(
      {
        lab: { ...rigid, v },
        animateDrive: true,
        hardware: true,
        body: false,
        explode: 0,
      },
      new Map(),
    );
    const shafts = car.children.filter((o) => o.name === "Motor shaft");
    const gears = car.children.filter((o) => o.userData.part === "pinion");
    const housing = car.children.find((o) => o.userData.part === "motor");
    assert.equal(shafts.length, v.motorCount);
    const q = shafts.map((o) => o.quaternion.clone()),
      g = gears.map((o) => o.quaternion.clone()),
      h = housing.quaternion.clone();
    advanceDrive(0.53);
    near(h.angleTo(housing.quaternion), 0);
    for (const [i, shaft] of shafts.entries()) {
      near(q[i].angleTo(shaft.quaternion), 0.53);
      near(g[i].angleTo(gears[i].quaternion), 0.53);
      const delta = shaft.quaternion.clone().multiply(q[i].clone().invert());
      near(
        delta.angleTo(
          gears[i].quaternion.clone().multiply(g[i].clone().invert()),
        ),
        0,
      );
    }
    advanceDrive(-0.53);
    shafts.forEach((o, i) => near(q[i].angleTo(o.quaternion), 0));
    car.traverse((o) => {
      if (o.isMesh) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
  }
  const { cameraMount, aimCamera } =
    await server.ssrLoadModule("/src/Onboard.tsx");
  const cam = new PerspectiveCamera();
  const camLab = {
    ...lab,
    v: { ...platform("Drift", 16, true).vehicle, cameraPitch: 0 },
  };
  const mount = cameraMount(camLab),
    pose = { x: 0, y: 2, a: 0 };
  aimCamera(cam, mount, pose, camLab, 2);
  near(cam.position.z, (camLab.v.roof + 2.5 + camLab.v.cameraSize / 2) / 1000);
  near(cam.position.y, -2);
  near(cam.getWorldDirection(new Vector3()).x, 1);
  camLab.v.cameraYaw = 90;
  camLab.v.cameraPitch = -30;
  camLab.v.cameraFov = 90;
  aimCamera(cam, mount, pose, camLab, 2);
  const direction = cam.getWorldDirection(new Vector3());
  near(direction.z, -0.5);
  near(direction.y, -Math.sqrt(0.75));
  near(cam.projectionMatrix.elements[0], 1);
  const parent = {
    id: "root",
    part: "plate",
    x: 2,
    y: 0,
    z: 12,
    roll: 0,
    pitch: 0,
    yaw: 90,
  };
  const child = {
    ...parent,
    id: "cam",
    part: "camera",
    x: 0,
    y: 5,
    z: 0,
    yaw: 0,
    parent: "root",
  };
  camLab.workshop = { ...emptyWorkshop, placements: [parent, child] };
  const attached = cameraMount(camLab, child);
  near(attached.position.x, (2 - 5 - camLab.v.cameraSize / 2) / 1000);
  near(attached.position.z, (12 + camLab.v.cameraSize / 2) / 1000);
  const span = (v) =>
    bench({ ...lab, v }).find((c) => c.label === "Output / rear hubs").pass;
  assert.ok(span(defaults));
  assert.equal(span({ ...defaults, gearPlane: 80 }), false);
  console.log(
    "Checked 29 platforms, 21 Formula body variants, 8 courses, lap timing, 14 brushed motors, all " +
      builtIns.length +
      " default STL solids, suspension and spindle alignment, front wheel interference, gear placement and differential speeds.",
  );
} finally {
  await server.close();
}
