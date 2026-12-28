import { Matrix4, Mesh, Vector3, type Object3D } from "three";
import type { LabProps } from "./vehicle";
import { plateSegments } from "./fabrication";
import { definition } from "./parts";

export const sleeveSegments = 24;
// Rendering and interference checks share the same wheel cross-section.
// Axial coordinates start at the upright midpoint and increase outboard.
export function wheelProfile(lab: LabProps) {
  const { g } = lab;
  const tyreBore = definition(lab, "tyre").values.rim / 2;
  const rim = Math.min(g.diameter * 0.475, tyreBore);
  const shaft = definition(lab, "bearing").values.bore / 2;
  const boss = Math.max(shaft + 1.5, definition(lab, "hex").values.size * 0.53);
  return {
    tyreBore,
    rim,
    barrel: rim * 0.9,
    lip: rim * 1.03,
    lipHalf: 0.65,
    boss,
    spokeStart: boss * 0.8,
    spokeEnd: rim * 0.93,
    spokeHalf: 1.35,
    spokeWidth: 3.4,
    spokeX: 1.8,
  };
}

const names = {
  deck: "Fixed bracket",
  FLlower: "Lower wishbone",
  FLupper: "Upper wishbone",
  FLshock: "Damper",
  arm: "Steering arm",
  tie: "Tie rod",
};
type Zone = "rim" | "tyre" | "spoke path";
type Band = {
  zone: Zone;
  from: number;
  to: number;
  inner: number;
  outer: number;
};
export type WheelInspection = {
  corner: "FL" | "FR";
  angle: number;
  problem?: string;
  contacts: { part: string; zones: Zone[] }[];
};

function clip(points: Vector3[], x: number, direction: number) {
  const clipped: Vector3[] = [];
  let a = points[points.length - 1];
  for (const b of points) {
    const from = (a.x - x) * direction >= 0,
      to = (b.x - x) * direction >= 0;
    if (from !== to) clipped.push(a.clone().lerp(b, (x - a.x) / (b.x - a.x)));
    if (to) clipped.push(b);
    a = b;
  }
  return clipped;
}

// Clip the entire triangle to the axial slab. Its projection onto the YZ
// plane is convex, so all radii between its minimum and maximum occur.
// Testing only vertices would miss long arms passing right through the lip.
export function crossesBand(a: Vector3, b: Vector3, c: Vector3, band: Band) {
  const { from, to, inner, outer } = band;
  if (Math.max(a.x, b.x, c.x) < from || Math.min(a.x, b.x, c.x) > to)
    return false;
  const polygon = clip(clip([a, b, c], from, 1), to, -1);
  let p = polygon[polygon.length - 1],
    max = 0,
    min = Infinity,
    pos = false,
    neg = false,
    area = 0;
  for (const q of polygon) {
    const dy = q.y - p.y,
      dz = q.z - p.z,
      len = dy * dy + dz * dz;
    const t = len ? Math.max(0, Math.min(1, -(p.y * dy + p.z * dz) / len)) : 0;
    min = Math.min(min, (p.y + t * dy) ** 2 + (p.z + t * dz) ** 2);
    max = Math.max(max, q.y * q.y + q.z * q.z);
    const cross = p.y * q.z - p.z * q.y;
    area += cross;
    pos ||= cross > 0;
    neg ||= cross < 0;
    p = q;
  }
  if (Math.abs(area) > 1e-10 && !(pos && neg)) min = 0; // projection contains the axis
  return min <= outer * outer && max >= inner * inner;
}

function meshContacts(mesh: Mesh, toWheel: Matrix4, bands: Band[]) {
  mesh.updateMatrix();
  const matrix = new Matrix4().multiplyMatrices(toWheel, mesh.matrix);
  const geo = mesh.geometry,
    positions = geo.getAttribute("position"),
    index = geo.index;
  const hits = new Set<Zone>();
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  const read = (p: Vector3, i: number) =>
    p
      .fromBufferAttribute(positions, index ? index.getX(i) : i)
      .applyMatrix4(matrix);
  for (let i = 0; i < (index?.count ?? positions.count); i += 3) {
    read(a, i);
    read(b, i + 1);
    read(c, i + 2);
    for (const band of bands)
      if (!hits.has(band.zone) && crossesBand(a, b, c, band))
        hits.add(band.zone);
  }
  return hits;
}

export function inspectWheel(
  lab: LabProps,
  sign: number,
  angle: number,
  hub: Matrix4,
  parts: Object3D[],
  problem?: string,
): WheelInspection {
  const { offset, width, diameter } = lab.g;
  const p = wheelProfile(lab);
  const from = offset - width / 2,
    to = offset + width / 2;
  // The inner edges are straight chords. A full turn sweeps material
  // down to the apothem of each bore (two arc edges per curve segment).
  const barrelBore = p.barrel * Math.cos(Math.PI / (2 * sleeveSegments));
  const tyreBore = p.tyreBore * Math.cos(Math.PI / (2 * plateSegments));
  const bands: Band[] = [
    { zone: "rim", from, to, inner: barrelBore, outer: p.rim },
    ...[from, to].map((x) => ({
      zone: "rim" as const,
      from: x - p.lipHalf,
      to: x + p.lipHalf,
      inner: barrelBore,
      outer: p.lip,
    })),
    { zone: "tyre", from, to, inner: tyreBore, outer: diameter / 2 },
    {
      zone: "spoke path",
      from: offset + p.spokeX - p.spokeWidth / 2,
      to: offset + p.spokeX + p.spokeWidth / 2,
      inner: p.spokeStart,
      outer: Math.hypot(p.spokeEnd, p.spokeHalf),
    },
  ];
  const toWheel = new Matrix4()
    .makeScale(sign, 1, 1)
    .multiply(hub.clone().invert());
  const contacts = new Map<string, Set<Zone>>();
  if (p.tyreBore + 0.25 >= diameter / 2 || p.spokeStart >= p.spokeEnd)
    problem = "Check tyre and rim dimensions";
  if (!problem)
    for (const obj of parts) {
      const key = obj.userData.part as keyof typeof names;
      if (!(obj instanceof Mesh) || !names[key]) continue;
      const zones = meshContacts(obj, toWheel, bands);
      if (!zones.size) continue;
      obj.userData.wheelContact = true;
      const group = contacts.get(key) ?? new Set<Zone>();
      for (const zone of zones) group.add(zone);
      contacts.set(key, group);
    }
  return {
    corner: sign < 0 ? "FL" : "FR",
    angle,
    problem,
    contacts: Object.entries(names)
      .filter(([k]) => contacts.has(k))
      .map(([key, part]) => ({ part, zones: [...contacts.get(key)!].sort() })),
  };
}
