import { designedDeck } from "./chassisCad";
import * as T from "three";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import { download, type Vehicle, type Part } from "./vehicle";
import type { Layout } from "./model";

export const plateSegments = 18;
export function plate(
  outline: [number, number][],
  holes: number[][],
  depth: number,
) {
  const path = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
  for (const [x, y, r] of holes) {
    const cut = new T.Path();
    cut.absarc(x, y, r, 0, Math.PI * 2, false);
    path.holes.push(cut);
  }
  return new T.ExtrudeGeometry(path, {
    depth,
    bevelEnabled: false,
    curveSegments: plateSegments,
  });
}
export function deck(v: Vehicle, axle?: "F" | "R") {
  if (v.chassis) {
    try {
      return designedDeck(v);
    } catch {
      /* Keep assembly visible if a saved polygon is invalid. */
    }
  }
  const w = v.deck / 2,
    l = v.wheelbase,
    slot = Math.min(w - 9, 27);
  const holes = [-1, 1].flatMap((s) =>
    [-l + 43, -38].map((y) => [s * (w - 7), y, v.screw / 2]),
  );
  if (axle === "F")
    return plate(
      [
        [-w, -60],
        [w, -60],
        [w, -27],
        [w - 7, -20],
        [-w + 7, -20],
        [-w, -27],
      ],
      holes.filter((_, i) => i % 2 === 1),
      v.thickness,
    );
  const front = axle === "R" ? -l + 60 : -20;
  // Extend the bus rails behind the drive axle to the tag-axle carrier.
  const back = -l + 10 - (v.tagGap || 0);
  return plate(
    [
      [-w, back],
      [slot - 9, back],
      [slot - 9, back + 23],
      [slot, back + 23],
      [slot, back],
      [w, back],
      [w, front - 7],
      [w - 7, front],
      [-w + 7, front],
      [-w, front - 7],
    ],
    axle === "R" ? holes.filter((_, i) => i % 2 === 0) : holes,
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

export { shell } from "./mounts";
export const printOptions = [
  "Deck",
  "Servo horn",
  "Drag link",
  "Tie rod",
  "Fit strip",
  "Body shell",
] as const;
export type Printable = (typeof printOptions)[number];
export function exportFitStrip(v: Vehicle) {
  const geo = fitStrip(v);
  const mesh = new T.Mesh(geo);
  const stl = new STLExporter().parse(mesh, { binary: true });
  download("Fit strip.stl", stl.buffer, "model/stl");
  geo.dispose();
  [mesh.material].flat().forEach((m) => m.dispose());
}
export function imported(part: Pick<Part, "stl">) {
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
