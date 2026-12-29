import { createServer } from "vite";
import { checkSolid } from "../tests/solid.mjs";
import assert from "node:assert/strict";
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
  optimizeDeps: { noDiscovery: true },
});
try {
  const load = (k) => server.ssrLoadModule("/src/" + k + ".ts");
  const { platform, styles, scales } = await load("presets"),
    { definition } = await load("parts"),
    { geometry, extent } = await load("componentGeometry"),
    {
      preset,
      problem,
      contour,
      vertices,
      holes,
      choices,
      outlineError,
      contains,
      rect,
      overlaps,
    } = await load("outline"),
    { supportSTL } = await load("mounts"),
    { pieces, trim } = await load("chassisCad"),
    { browserSweep } = await load("browserGeometry"),
    { wheelZones } = await load("adaptive");
  let count = 0;
  function solid(name, geo) {
    try {
      checkSolid(name, Buffer.from(supportSTL({ geo })));
      count++;
      return extent(geo);
    } finally {
      geo.dispose();
    }
  }
  for (const style of styles)
    for (const scale of scales(style)) {
      const p = platform(
        style,
        scale,
        ["Drift", "Formula 1"].includes(style) && scale <= 18,
      );
      for (const shape of choices.shape.enum.filter((s) => s !== "Custom")) {
        const v = { ...p.vehicle, chassis: preset(p.vehicle, shape) };
        const lab = { v, g: p.A, workshop: p.workshop };
        assert.equal(outlineError(v), "");
        const name = [style, scale, shape].join("/");
        const { size } = solid(
          name + " deck",
          geometry(definition(lab, "deck")),
        );
        const ys = contour(v).map((q) => q[1]);
        assert.ok(
          Math.abs(size.y - Math.max(...ys) + Math.min(...ys)) < 0.005,
          name,
        );
        solid(name + " shell", geometry(definition(lab, "shell")));
      }
    }
  const { vehicle: v, A: g, workshop } = platform("Drift", 16, true);
  for (const build of choices.build.enum)
    for (const finish of choices.finish.enum) {
      const car = {
        ...v,
        chassis: { ...preset(v, "Narrow waist"), build, finish, bosses: true },
      };
      const part = definition({ v: car, g, workshop }, "deck");
      const [total, ...modules] = pieces(car).map(
        (piece) =>
          solid(build + " " + piece + " " + finish, geometry(part, piece))
            .volume,
      );
      if (build === "Modular")
        assert.ok(Math.abs(total - modules.reduce((a, b) => a + b, 0)) < 0.001);
    }
  assert.ok(
    problem([
      [0, 0],
      [10, 10],
      [0, 10],
      [10, 0],
    ]),
  );
  const notch = [
    [-10, -10],
    [10, -10],
    [10, -1],
    [0, -1],
    [0, 1],
    [10, 1],
    [10, 10],
    [-10, 10],
  ];
  assert.equal(problem(notch), "");
  assert.ok(!contains(notch, rect(0, 0, 10, 10)));
  const car = { ...v, chassis: preset(v, "Trapezium") };
  const lab = { v: car, g, workshop, rows: browserSweep(g) };
  assert.notDeepEqual(holes(car), holes(v));
  const width = car.chassis.front;
  car.chassis.front = 120;
  const { fronts } = wheelZones(lab);
  assert.ok(fronts.every((q) => overlaps(contour(car), q)));
  const result = trim(vertices(car), fronts, car.chassis.tyre + 0.1);
  assert.ok(fronts.every((q) => !overlaps(result, q, car.chassis.tyre)));
  car.chassis.front = width;
  const dimensions = () =>
    solid("Adaptive", geometry(definition(lab, "shell"))).size;
  const before = dimensions();
  car.packH += 80;
  assert.ok(dimensions().z > before.z);
  car.chassis.mode = "Independent";
  const unchanged = dimensions();
  car.chassis = null;
  assert.deepEqual(dimensions(), unchanged);
  console.log(
    "Checked " +
      count +
      " printable deck, reinforcement and shell meshes, plus concave outlines, steering trim, adaptive fit and scale.",
  );
} finally {
  await server.close();
}
