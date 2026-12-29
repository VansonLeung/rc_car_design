import type { Point } from "./model";
import type { Vehicle } from "./vehicle";
import schema from "../../docs/profile.schema.json";

export const choices = schema.$defs.Chassis.properties;
export type Chassis = {
  shape: (typeof choices.shape.enum)[number];
  points: Point[];
  front: number;
  rear: number;
  waist: number;
  symmetric: boolean;
  fixed: boolean;
  finish: (typeof choices.finish.enum)[number];
  corner: number;
  mode: (typeof choices.mode.enum)[number];
  side: number;
  top: number;
  tyre: number;
  cable: number;
  edge: number;
  smooth: number;
  build: (typeof choices.build.enum)[number];
  rib: number;
  height: number;
  bosses: boolean;
  bedX: number;
  bedY: number;
};
const mm = (x: number) => +x.toFixed(3);
export function preset(v: Vehicle, shape: Chassis["shape"]): Chassis {
  const w = v.deck,
    n = 16 / v.modelScale;
  return {
    shape,
    points: [],
    front: mm(
      w *
        (shape === "Trapezium"
          ? 0.74
          : shape === "Formula"
            ? 0.48
            : shape === "Diamond"
              ? 0.46
              : 1),
    ),
    rear: mm(
      w *
        (shape === "Reverse trapezium"
          ? 0.74
          : shape === "Diamond"
            ? 0.46
            : shape === "Formula"
              ? 0.82
              : 1),
    ),
    waist: mm(w * (shape === "Narrow waist" ? 0.7 : 1)),
    symmetric: true,
    fixed: false,
    finish: "Sharp",
    corner: mm(3 * n),
    mode: "Adaptive fit",
    side: mm(2 * n),
    top: mm(3 * n),
    tyre: mm(3 * n),
    cable: mm(3 * n),
    edge: mm(n),
    smooth: mm(6 * n),
    build: "Solid plate",
    rib: mm(3 * n),
    height: mm(5 * n),
    bosses: false,
    bedX: 220,
    bedY: 220,
  };
}
export function scaleChassis(c: Chassis | null | undefined, k: number) {
  if (!c) return null;
  const copy = {
    ...c,
    points: c.points.map(([x, y]): Point => [x * k, y * k]),
  };
  for (const key of [
    "front",
    "rear",
    "waist",
    "corner",
    "side",
    "top",
    "tyre",
    "cable",
    "edge",
    "smooth",
    "rib",
    "height",
  ] as const)
    copy[key] *= k;
  return copy;
}
const unit = (v: Vehicle) => 10 / (v.modelScale || 10);
export function vertices(v: Vehicle): Point[] {
  const s = unit(v),
    front = -20 * s,
    back = -v.wheelbase + 10 * s - (v.tagGap || 0),
    w = v.deck / 2,
    c = v.chassis;
  if (!c) {
    const slot = Math.min(w - 9 * s, 27 * s);
    return [
      [-w, back],
      [slot - 9 * s, back],
      [slot - 9 * s, back + 23 * s],
      [slot, back + 23 * s],
      [slot, back],
      [w, back],
      [w, front - 7 * s],
      [w - 7 * s, front],
      [-w + 7 * s, front],
      [-w, front - 7 * s],
    ];
  }
  if (c.shape === "Custom") return c.points;
  const a = c.front / 2,
    b = c.rear / 2,
    m = c.waist / 2;
  const side: Point[] = [[a, 0]];
  switch (c.shape) {
    case "Octagon":
      side[0][0] *= 0.72;
      side.push([a, 0.08], [b, 0.92]);
      break;
    case "Diamond":
      side.push([m, 0.5]);
      break;
    case "Narrow waist":
      side.push([a, 0.16], [m, 0.32], [m, 0.66], [b, 0.81]);
      break;
    case "Formula":
      side.push([a, 0.16], [m, 0.29], [m, 0.69], [b, 0.85]);
      break;
  }
  side.push([c.shape === "Octagon" ? 0.72 * b : b, 1]);
  return [
    ...side,
    ...side
      .slice()
      .reverse()
      .map(([x, y]): Point => [-x, y]),
  ].map(([x, t]) => [mm(x), mm(front + t * (back - front))]);
}
export const distance = (a: Point, b: Point) =>
  Math.hypot(b[0] - a[0], b[1] - a[1]);
export const edges = (p: Point[]) =>
  p.map((a, i): [Point, Point] => [a, p[(i + 1) % p.length]]);
const cross = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
function gap(p: Point, a: Point, b: Point) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    t = Math.min(
      1,
      Math.max(
        0,
        ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1),
      ),
    );
  return distance(p, [a[0] + dx * t, a[1] + dy * t]);
}
function intersects(a: Point, b: Point, c: Point, d: Point) {
  return (
    (cross(a, b, c) * cross(a, b, d) < 0 &&
      cross(c, d, a) * cross(c, d, b) < 0) ||
    Math.min(gap(a, c, d), gap(b, c, d), gap(c, a, b), gap(d, a, b)) < 1e-6
  );
}
export function problem(p: Point[], finished = false) {
  if (p.length < 3 || (!finished && p.length > 128))
    return "Use 3 to 128 vertices.";
  const lines = edges(p);
  for (const [i, [a, b]] of lines.entries()) {
    if (
      !a.every(Number.isFinite) ||
      distance(a, b) < (finished ? 0.00001 : 0.01)
    )
      return "Separate coincident vertices.";
    const prev = p[(i + p.length - 1) % p.length];
    if (gap(b, prev, a) < 0.001 || gap(prev, a, b) < 0.001)
      return "An edge folds back on itself.";
    for (let j = i + 2; j < p.length; j++)
      if (!(i === 0 && j === p.length - 1) && intersects(a, b, ...lines[j]))
        return "Edges cross. Move the red outline back into a simple polygon.";
  }
  if (
    Math.abs(lines.reduce((area, [a, b]) => area + cross([0, 0], a, b), 0)) <
    0.1
  )
    return "Outline has no usable area.";
  return "";
}
// Limit setbacks on short edges so two neighbouring fillets never consume an edge.
export function contour(v: Vehicle): Point[] {
  const c = v.chassis,
    p = vertices(v);
  if (!c || c.finish === "Sharp" || !c.corner) return p;
  return p.flatMap((b, i) => {
    const a = p[(i + p.length - 1) % p.length],
      d = p[(i + 1) % p.length],
      l = distance(b, a),
      r = distance(b, d);
    if (l < 0.01 || r < 0.01) return [b];
    const u = [(a[0] - b[0]) / l, (a[1] - b[1]) / l],
      w = [(d[0] - b[0]) / r, (d[1] - b[1]) / r];
    const half =
      Math.acos(Math.max(-1, Math.min(1, u[0] * w[0] + u[1] * w[1]))) / 2;
    if (Math.cos(half) < 1e-6 || half < 1e-6) return [b];
    const trim = Math.min(
      l * 0.44,
      r * 0.44,
      c.finish === "Round" ? c.corner / Math.tan(half) : c.corner,
    );
    const start: Point = [b[0] + trim * u[0], b[1] + trim * u[1]],
      end: Point = [b[0] + trim * w[0], b[1] + trim * w[1]];
    if (c.finish === "Chamfer") return [start, end];
    const radius = trim * Math.tan(half),
      sign = Math.sign(cross(a, b, d));
    const cx = start[0] + sign * radius * u[1],
      cy = start[1] - sign * radius * u[0],
      angle = Math.atan2(start[1] - cy, start[0] - cx);
    return Array.from({ length: 7 }, (_, j): Point => {
      const t = angle + (sign * (Math.PI - 2 * half) * j) / 6;
      return [cx + radius * Math.cos(t), cy + radius * Math.sin(t)];
    });
  });
}
export function inside(p: Point[], [x, y]: Point) {
  let hit = false;
  for (const [[ax, ay], [bx, by]] of edges(p))
    if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay))
      hit = !hit;
  return hit;
}
export const margin = (p: Point[], a: Point) =>
  (inside(p, a) ? 1 : -1) * Math.min(...edges(p).map(([b, c]) => gap(a, b, c)));
export const rect = (x: number, y: number, w: number, l: number): Point[] => [
  [x - w / 2, y - l / 2],
  [x + w / 2, y - l / 2],
  [x + w / 2, y + l / 2],
  [x - w / 2, y + l / 2],
];
export function contains(p: Point[], q: Point[]) {
  return (
    q.every((a) => inside(p, a)) &&
    !edges(p).some(([a, b]) =>
      edges(q).some(([c, d]) => intersects(a, b, c, d)),
    )
  );
}
export function overlaps(p: Point[], q: Point[], pad = 0) {
  const e = edges(q);
  return (
    inside(p, q[0]) ||
    inside(q, p[0]) ||
    edges(p).some(([a, b]) =>
      e.some(
        ([c, d]) =>
          intersects(a, b, c, d) || Math.min(gap(a, c, d), gap(c, a, b)) < pad,
      ),
    )
  );
}
export function rangeAt(p: Point[], y: number) {
  const xs: number[] = [];
  for (const [[x, a], [z, b]] of edges(p)) {
    if (y < Math.min(a, b) || y > Math.max(a, b)) continue;
    if (a === b) xs.push(x, z);
    else xs.push(x + ((z - x) * (y - a)) / (b - a));
  }
  return [Math.min(...xs), Math.max(...xs)];
}
export function screwLift(v: Vehicle) {
  const c = v.chassis;
  if (!c) return 0;
  if (c.build === "Double deck") return c.height + v.thickness;
  return c.bosses ? Math.min(6 * unit(v), c.height) : 0;
}
export function holes(v: Vehicle, p = contour(v)) {
  const s = unit(v),
    r = v.screw / 2;
  return [-v.wheelbase + 43 * s, -38 * s].flatMap((y) =>
    [-1, 1].map((sign) => {
      const limit = rangeAt(p, y)[sign < 0 ? 0 : 1] * sign;
      let x = v.deck / 2 - 7 * s;
      if (v.chassis && !v.chassis.fixed && Number.isFinite(limit)) {
        const min = r + v.chassis.edge + 0.01;
        x = Math.max(min, limit - Math.max(7 * s, min));
        while (x > min && margin(p, [x * sign, y]) < min) x -= s * 0.5;
      }
      return [sign * x, y, r] as [number, number, number];
    }),
  );
}
export function outlineError(v: Vehicle) {
  if (!v.chassis) return "";
  const p = contour(v);
  const error = problem(vertices(v)) || problem(p, true);
  if (error) return error;
  const h = holes(v, p);
  if (
    h.some(
      ([x, y, r], i) =>
        margin(p, [x, y]) <= r + v.chassis!.edge ||
        h
          .slice(i + 1)
          .some(
            ([a, b]) => Math.hypot(a - x, b - y) <= 2 * r + v.chassis!.edge,
          ),
    )
  )
    return "Mount holes lack edge clearance. Widen the deck or unlock mounts.";
  return "";
}
