import { designedDeck, type DeckPiece } from "./chassisCad";
import { outlineError, problem, contour, vertices } from "./outline";
import * as T from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import { bar, deck, plate, shell, imported } from "./fabrication";
import type { Component } from "./parts";
import { validFormula } from "./formula";
import { referencePart } from "./scaling";
import { download, mountMethods, specs, rad, type Vehicle } from "./vehicle";
import type { Layout, Point } from "./model";

const circle = (r: number, n = 72, phase = 0): Point[] =>
  Array.from({ length: n }, (_, i) => [
    r * Math.cos((i * 2 * Math.PI) / n + phase),
    r * Math.sin((i * 2 * Math.PI) / n + phase),
  ]);
function box(w: number, l: number, h: number) {
  return new T.BoxGeometry(w, l, h).translate(0, 0, h / 2);
}
function check(valid: boolean, message: string) {
  if (!valid) throw Error(message);
}
function gear(p: Component) {
  const q = p.values,
    n = q.spur ?? q.pinion,
    m = q.module,
    r = (n * m) / 2,
    root = r - 1.25 * m,
    tip = r + m;
  const bore = q.bore / 2,
    holes = q.holes ?? 0,
    slot = (bore + root) / 2;
  check(bore + 0.3 < root, "The bore reaches the tooth roots.");
  check(
    !holes ||
      (q.holeSize + 0.8 < root - bore &&
        (holes === 1 ||
          q.holeSize + 0.8 < 2 * slot * Math.sin(Math.PI / holes))),
    "Reduce the openings or the hole count to leave a web between teeth and bore.",
  );
  // Approximate involute flanks, radial extension below the base circle.
  const pressure = q.pressure * rad,
    base = r * Math.cos(pressure);
  const inv = (radius: number) => {
    const a = Math.acos(Math.min(1, base / radius));
    return Math.tan(a) - a;
  };
  const half = (a: number) =>
    Math.PI / (2 * n) - q.lash / (2 * r) + inv(r) - inv(a);
  check(
    half(tip) > 0.00001 && half(root) < Math.PI / n,
    "The flank would cross the next tooth. Reduce backlash or the pressure angle.",
  );
  const path: Point[] = [];
  for (let i = 0; i < n; i++) {
    const theta = (i * 2 * Math.PI) / n;
    for (const side of [-1, 1])
      for (let j = 0; j <= 5; j++) {
        const radius = root + ((tip - root) * (side < 0 ? j : 5 - j)) / 5,
          a = theta + side * half(radius);
        path.push([radius * Math.cos(a), radius * Math.sin(a)]);
      }
  }
  return plate(
    path,
    [
      [0, 0, bore],
      ...circle(slot, holes).map(([x, y]) => [x, y, q.holeSize / 2]),
    ],
    q.face,
  );
}
export function geometry(p: Component, piece?: DeckPiece): T.BufferGeometry {
  const unit = p.values.unitScale;
  if (unit && unit > 0 && unit !== 1)
    return geometry(referencePart(p, 1 / unit), piece).scale(unit, unit, unit);
  const t = p.template,
    q = p.values,
    r = q.screw / 2;
  if (t === "mesh") {
    const geo = imported({ stl: p.stl! });
    return geo.scale(q.scale, q.scale, q.scale);
  }
  const vehicle = {
    ...q,
    chassis: p.chassis,
    packages: p.packages,
    modelScale: 10,
    frontMount: mountMethods[q.frontKind] ?? "none",
    rearMount: mountMethods[q.rearKind] ?? "none",
    magnetShape: q.squareMagnet ? "square" : "round",
    magnetTarget: q.doubleMagnet ? "magnet" : "steel",
    formulaStyle: specs.formulaStyle.enum[q.formulaIndex] ?? "Compact",
    bodyStyle: specs.bodyStyle.enum[q.styleIndex] ?? "Drift",
  } as unknown as Vehicle;
  if (t === "deck") {
    const error = outlineError(vehicle);
    if (error) throw Error(error);
    return vehicle.chassis ? designedDeck(vehicle, piece) : deck(vehicle);
  }
  if (t === "shell") {
    if (vehicle.chassis && vehicle.chassis.mode !== "Independent") {
      const error =
        problem(vertices(vehicle)) || problem(contour(vehicle), true);
      if (error) throw Error(error);
    }
    check(
      q.arch + 2 * q.wall < q.overhang &&
        q.arch * 2 < q.wheelbase &&
        q.sill < q.diameter / 2 &&
        (!q.tagGap ||
          (q.tagGap > 2 * q.arch &&
            q.tagGap + q.arch + 2 * q.wall < q.overhang + q.rearExtra)) &&
        (vehicle.bodyStyle === "Formula 1"
          ? validFormula(vehicle, 1)
          : q.roof > q.diameter / 2 + q.arch + 11),
      "Check the arch radius, overhang, sill and roof.",
    );
    return shell(q as unknown as Layout, vehicle);
  }
  if (t === "spur" || t === "pinion") return gear(p);
  if (t === "screw") {
    check(q.head > q.shaft, "The screw head must be wider than the shank.");
    // Join the rings with a shared seam and a single vertex per pole.
    const positions: number[] = [0, 0, 0],
      triangles: number[] = [];
    const n = 36;
    for (const [radius, z] of [
      [q.shaft / 2, 0],
      [q.shaft / 2, q.length],
      [q.head / 2, q.length],
      [q.head / 2, q.length + q.shaft * 0.75],
      [q.shaft * 0.28, q.length + q.shaft * 0.75],
      [q.shaft * 0.28, q.length + q.shaft * 0.35],
    ]) {
      for (const [x, y] of circle(radius, n)) positions.push(x, y, z);
    }
    const cap = positions.length / 3;
    positions.push(0, 0, q.length + q.shaft * 0.35);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      triangles.push(0, j + 1, i + 1, cap, 1 + 5 * n + i, 1 + 5 * n + j);
      for (let k = 0; k < 5; k++) {
        const a = 1 + n * k + i,
          b = 1 + n * k + j;
        triangles.push(a, b, b + n, a, b + n, a + n);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    g.setIndex(triangles);
    g.computeVertexNormals();
    return g;
  }
  if (t === "tyre" || t === "hex" || t === "bearing") {
    const outer = q.diameter ?? q.size ?? q.od,
      inner = q.bore ?? q.rim;
    check(
      outer > inner + 0.5,
      "Increase the outer diameter or reduce the bore.",
    );
    return plate(
      t === "hex" ? circle(outer / Math.sqrt(3), 6) : circle(outer / 2),
      [[0, 0, inner / 2]],
      q.width ?? q.depth,
    );
  }
  if (t === "output") {
    check(
      q.diffDiameter > q.bore + 1,
      "The rear output bore exceeds the case diameter.",
    );
    return plate(circle(q.diffDiameter / 2), [[0, 0, q.bore / 2]], q.diffWidth);
  }
  if (t === "motor") return plate(circle(q.motorD / 2), [], q.motorL);
  if (t === "esc") return box(q.escW, q.escL, q.escH);
  if (t === "vtx") return box(q.vtxW, q.vtxL, q.vtxH);
  if (t === "camera") return box(q.cameraSize, q.cameraSize, q.cameraSize);
  if (t === "servo") return box(q.servoW, q.servoD, q.servoH);
  if (t === "battery") return box(q.packW, q.packL, q.packH);
  if (t === "knuckle" || t === "plate") {
    const x = q.width / 2,
      y = (q.height ?? q.length) / 2;
    const holes: number[][] = [];
    if (t === "knuckle") {
      check(
        q.seat + 1 < q.width && q.seat + 4 * r + 2 < q.height,
        "The bearing seat or pivot bores cross the carrier edge.",
      );
      holes.push([0, 0, q.seat / 2], [0, y - r - 1, r], [0, -y + r + 1, r]);
    } else {
      check(
        q.edge > r && Math.min(x, y) > q.edge + r,
        "Move mounting holes away from edges and one another.",
      );
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          holes.push([a * (x - q.edge), b * (y - q.edge), r]);
    }
    const c = Math.min(2, x * 0.12, y * 0.12);
    return plate(
      [
        [-x + c, -y],
        [x - c, -y],
        [x, -y + c],
        [x, y - c],
        [x - c, y],
        [-x + c, y],
        [-x, y - c],
        [-x, -y + c],
      ],
      holes,
      q.depth,
    );
  }
  if (t.endsWith("shock")) return plate(circle(q.od / 2), [[0, 0, r]], q.tower);
  if (t.endsWith("upper") || t.endsWith("lower")) {
    const length = q.upper ?? q.lower,
      b = q.spread / 2,
      a = r + 2;
    return plate(
      [
        [-a, -b - a],
        [a, -b - a],
        [length + a, -a],
        [length + a, a],
        [a, b + a],
        [-a, b + a],
        [-a, b - a],
        [length - 2 * a, 0],
        [-a, a - b],
      ],
      [
        [0, -b, r],
        [0, b, r],
        [length, 0, r],
      ],
      q.depth,
    );
  }
  const length = q.horn ?? q.link ?? q.rod ?? q.arm ?? 2 * q.rack;
  check(length > 2 * r + 0.5, "Increase the hole spacing or reduce the bore.");
  if (t === "horn" || t === "rack") {
    const shaft = t === "horn" ? q.shaft / 2 : r;
    const width = Math.max(shaft, r) + 2.5;
    const holes: number[][] = [
      [0, 0, shaft],
      [length, 0, r],
    ];
    if (t === "rack") {
      check(q.rack > 2 * r + 0.5, "Rack bores overlap.");
      holes.push([q.rack, 0, r]);
    } else if (q.holes > 1) {
      check(
        q.pitch > 2 * r + 0.4 &&
          length - q.pitch * (q.holes - 1) > shaft + r + 0.5,
        "The horn holes overlap. Increase radius or use fewer holes.",
      );
      for (let i = 1; i < q.holes; i++)
        holes.push([length - i * q.pitch, 0, r]);
    }
    const path: Point[] = [];
    for (let i = 0; i <= 20; i++) {
      const a = -Math.PI / 2 + (Math.PI * i) / 20;
      path.push([length + width * Math.cos(a), width * Math.sin(a)]);
    }
    for (let i = 0; i <= 20; i++) {
      const a = Math.PI / 2 + (Math.PI * i) / 20;
      path.push([width * Math.cos(a), width * Math.sin(a)]);
    }
    return plate(path, holes, q.depth);
  }
  return bar(length, q.screw).scale(1, 1, q.depth / 3);
}
export function extent(geo: T.BufferGeometry) {
  geo.computeBoundingBox();
  const size = geo.boundingBox!.getSize(new T.Vector3());
  const pos = geo.getAttribute("position"),
    index = geo.index;
  const vertex = (n: number) =>
    new T.Vector3().fromBufferAttribute(pos, index ? index.getX(n) : n);
  let vol = 0;
  for (let i = 0; i < (index?.count ?? pos.count); i += 3)
    vol += vertex(i).dot(vertex(i + 1).cross(vertex(i + 2))) / 6;
  return { size, volume: Math.abs(vol) / 1000 };
}
export function exportComponent(p: Component) {
  const geo = geometry(p);
  if (p.orientation === "On edge") geo.rotateX(Math.PI / 2);
  if (p.orientation === "Upright") geo.rotateY(Math.PI / 2);
  geo.computeBoundingBox();
  geo.translate(0, 0, -geo.boundingBox!.min.z);
  const obj = new T.Mesh(geo);
  const binary = new STLExporter().parse(obj, { binary: true });
  download(p.name + ".stl", binary.buffer, "model/stl");
  geo.dispose();
  [obj.material].flat().forEach((m) => m.dispose());
}
