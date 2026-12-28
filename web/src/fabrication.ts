import * as T from "three";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import { download, type Vehicle, type Part } from "./vehicle";
import type { Layout } from "./model";

function plate(outline: [number, number][], holes: number[][], depth: number) {
  const path = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
  for (const [x, y, r] of holes) {
    const cut = new T.Path();
    cut.absarc(x, y, r, 0, Math.PI * 2, false);
    path.holes.push(cut);
  }
  return new T.ExtrudeGeometry(path, {
    depth,
    bevelEnabled: false,
    curveSegments: 18,
  });
}
export function deck(v: Vehicle) {
  const w = v.deck / 2,
    l = v.wheelbase,
    slot = Math.min(w - 9, 27);
  const holes = [-1, 1].flatMap((s) =>
    [-l + 43, -38].map((y) => [s * (w - 7), y, v.screw / 2]),
  );
  return plate(
    [
      [-w, -l + 10],
      [slot - 9, -l + 10],
      [slot - 9, -l + 33],
      [slot, -l + 33],
      [slot, -l + 10],
      [w, -l + 10],
      [w, -27],
      [w - 7, -20],
      [-w + 7, -20],
      [-w, -27],
    ],
    holes,
    v.thickness,
  );
}
export function bar(length: number, bore: number) {
  const r = bore / 2 + 2.5;
  const shape = new T.Shape();
  shape.moveTo(0, -r);
  shape.lineTo(length, -r);
  shape.absarc(length, 0, r, -Math.PI / 2, Math.PI / 2, false);
  shape.lineTo(0, r);
  shape.absarc(0, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  for (const x of [0, length]) {
    const h = new T.Path();
    h.absarc(x, 0, bore / 2, 0, Math.PI * 2, false);
    shape.holes.push(h);
  }
  return new T.ExtrudeGeometry(shape, {
    depth: 3,
    bevelEnabled: false,
    curveSegments: 20,
  });
}
export function fitStrip(v: Vehicle) {
  return plate(
    [
      [-26, -6],
      [26, -6],
      [26, 6],
      [-26, 6],
    ],
    // Slightly stagger the bores so their tangent vertices cannot form
    // collinear, zero-area triangles after STL float32 rounding.
    [-2, -1, 0, 1, 2].map((i) => [
      10 * i,
      (i * i - 2) * 0.18,
      (v.screw + i * 0.1) / 2,
    ]),
    v.thickness,
  );
}

// Cross sections run from the driver's left sill over the roof to the right sill.
// The inner skin ends one wall thickness short of each bumper. Joining the
// lower edges and closing both ends leaves an open underside with a solid rim.
export function shell(g: Layout, v: Vehicle) {
  const w = v.bodyW / 2,
    L = v.wheelbase,
    t = v.wall;
  const start = -L - v.overhang,
    end = v.overhang;
  const positions: number[] = [],
    indices: number[] = [],
    shades: number[] = [];
  const cuts = new Set([start, end, -L, 0]);
  // Include a nearly vertical wall at both ends of each wheel opening.
  for (const axle of [0, -L])
    for (const sign of [-1, 1]) {
      for (const r of [v.arch, v.arch + 0.3]) {
        const y = axle + sign * r;
        if (y > start + t && y < end - t) cuts.add(y);
      }
    }
  for (let i = 1; i < 60; i++) cuts.add(start + ((end - start) * i) / 60);
  for (const axle of [0, -L])
    for (let i = -18; i <= 18; i++) {
      const y = axle + v.arch * Math.sin((i * Math.PI) / 36);
      if (y > start + t * 2 && y < end - t * 2) cuts.add(y);
    }
  const ys = [...cuts]
    .filter(
      (y) =>
        y === start ||
        y === end ||
        (y > start + t + 0.01 && y < end - t - 0.01),
    )
    .sort((a, b) => a - b)
    .filter((y, i, a) => !i || y - a[i - 1] > 0.001);
  const pitch = (y: number) => Math.abs(y + (L * v.cabin) / 100) / L;
  function section(y: number, inner: boolean) {
    const aft = y < (-L * v.cabin) / 100;
    const distance = Math.min(Math.abs(y), Math.abs(y + L));
    const arch =
      distance <= v.arch + 1e-6
        ? Math.sqrt(Math.max(0, v.arch ** 2 - distance ** 2)) + g.diameter / 2
        : v.sill;
    const bottom = Math.max(v.sill, arch);
    const bumper = Math.max(0, y, -L - y) / v.overhang;
    const hood =
      Math.max(g.diameter / 2 + v.arch + 7, v.sill + 12) - bumper ** 3 * 8;
    const waist = Math.max(bottom + 6, hood);
    const slope = Math.min(
      1,
      Math.max(0, (0.397 - pitch(y)) / (aft ? 0.18 : 0.23)),
    );
    const roof = waist + 4 + Math.max(0, v.roof - waist - 4) * slope;
    const width = w * (1 - 0.085 * bumper ** 5);
    const inset = inner ? t : 0;
    const a = width - inset,
      b = width * 0.92 - inset,
      c = width * (0.84 - 0.17 * slope) - inset;
    const path = [
      [-a + Math.min(2, (waist - bottom) * 0.08), bottom],
      [-a, waist - inset],
      [-b, waist + 2 - inset],
      [-c, roof - 1 - inset],
      [0, roof - inset],
      [c, roof - 1 - inset],
      [b, waist + 2 - inset],
      [a, waist - inset],
      [a - Math.min(2, (waist - bottom) * 0.08), bottom],
    ];
    const base = positions.length / 3;
    for (const [x, z] of path)
      positions.push(
        x,
        inner && y === start ? y + t : inner && y === end ? y - t : y,
        z,
      );
    return base;
  }
  const quad = (a: number, b: number, c: number, d: number, mat = 0) => {
    indices.push(a, c, b, a, d, c);
    shades.push(mat);
  };
  for (let i = 0; i < ys.length; i++) {
    const y = ys[i],
      outer = section(y, false),
      inner = section(y, true);
    if (i) {
      const mid = (y + ys[i - 1]) / 2,
        h = pitch(mid);
      for (let k = 0; k < 8; k++) {
        const a = outer + k,
          b = inner + k;
        const glass =
          k === 2 || k === 5
            ? h < 0.353 && h > 0.015
            : (k === 3 || k === 4) &&
              h > (mid < (-L * v.cabin) / 100 ? 0.221 : 0.17) &&
              h < 0.38;
        quad(a - 18, a, a + 1, a - 17, glass ? 1 : 0);
        quad(b - 18, b - 17, b + 1, b, 2);
      }
      quad(outer - 18, inner - 18, inner, outer, 2);
      quad(outer - 10, outer + 8, inner + 8, inner - 10, 2);
    }
    if (i === 0 || i === ys.length - 1) {
      for (const [base, flip] of [
        [outer, 0],
        [inner, 1],
      ]) {
        const vertices = Array.from(
          { length: 9 },
          (_, k) =>
            new T.Vector2(
              positions[3 * (base + k)],
              positions[3 * (base + k) + 2],
            ),
        );
        for (const tri of T.ShapeUtils.triangulateShape(vertices, [])) {
          if (Boolean(i) !== Boolean(flip)) tri.reverse();
          indices.push(...tri.map((k) => k + base));
          shades.push(flip ? 2 : 0, -1);
        }
      }
      if (i) quad(outer, inner, inner + 8, outer + 8, 2);
      else quad(outer, outer + 8, inner + 8, inner, 2);
    }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  shape.setIndex(indices);
  let offset = 0;
  for (let i = 0; i < shades.length; i++) {
    const mat = shades[i];
    if (mat < 0) continue;
    const n = shades[i + 1] === -1 ? 3 : 6;
    const prev = shape.groups.at(-1);
    if (prev && prev.materialIndex === mat) prev.count += n;
    else shape.addGroup(offset, n, mat);
    offset += n;
  }
  shape.computeVertexNormals();
  return shape;
}

export const printOptions = [
  "Deck",
  "Servo horn",
  "Drag link",
  "Tie rod",
  "Fit strip",
  "Body shell",
] as const;
export type Printable = (typeof printOptions)[number];
export function printGeometry(which: Printable, v: Vehicle, g: Layout) {
  switch (which) {
    case "Deck":
      return deck(v);
    case "Body shell":
      return shell(g, v);
    case "Fit strip":
      return fitStrip(v);
    default: {
      const length =
        which === "Servo horn"
          ? v.horn
          : which === "Drag link"
            ? v.link
            : g.rod;
      if (length <= v.screw + 0.5)
        throw Error(
          "The two holes would overlap. Increase the length or decrease the bore.",
        );
      return bar(length, v.screw);
    }
  }
}
export function exportPart(which: Printable, v: Vehicle, g: Layout) {
  const geo = printGeometry(which, v, g);
  geo.computeBoundingBox();
  geo.translate(0, 0, -geo.boundingBox!.min.z);
  const mesh = new T.Mesh(geo);
  const stl = new STLExporter().parse(mesh, { binary: true });
  download(which + ".stl", stl.buffer, "model/stl");
  geo.dispose();
  [mesh.material].flat().forEach((m) => m.dispose());
}
export function imported(part: Part) {
  const data = Uint8Array.from(atob(part.stl), (c) => c.charCodeAt(0));
  // Check the declared count before STLLoader allocates vertex buffers.
  if (
    data.length < 84 ||
    (84 + 50 * new DataView(data.buffer).getUint32(80, true) !== data.length &&
      !new TextDecoder()
        .decode(data.subarray(0, 80))
        .trimStart()
        .startsWith("solid"))
  )
    throw Error("Expected an ASCII or binary STL file.");
  const geo = new STLLoader().parse(data.buffer);
  const attr = geo.getAttribute("position");
  if (
    !attr ||
    attr.count < 3 ||
    attr.count % 3 ||
    !attr.array.every(Number.isFinite)
  )
    throw Error("Invalid STL triangles");
  geo.center();
  geo.computeBoundingBox();
  geo.translate(0, 0, -geo.boundingBox!.min.z);
  geo.computeVertexNormals();
  return geo;
}
export async function loadPart(file: File): Promise<Part> {
  if (file.size > 8 * 1024 * 1024)
    throw Error("STL size limit is 8 MiB per part.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768)
    text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  const part = {
    name: file.name.slice(0, 180),
    stl: btoa(text),
    x: 0,
    y: -100,
    z: 45,
    yaw: 0,
    roll: 0,
    pitch: 0,
    scale: 1,
  };
  const geo = imported(part);
  geo.dispose();
  return part;
}
