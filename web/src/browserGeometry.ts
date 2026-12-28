// Static build counterpart to lab/geometry.py. Angles are radians until
// wheel coordinates are produced. X points right, Y points forward.
import schema from "../../docs/profile.schema.json";
import type { Layout, Point, Wheel, Pose, Key } from "./model";

const eps = 1e-9;
const wrap = (a: number) =>
  Math.abs(a) <= Math.PI ? a : a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
function validate(g: Layout) {
  const rules = schema.$defs.Layout.properties;
  for (const k of Object.keys(rules) as Key[]) {
    const v = g[k],
      r = rules[k];
    if (
      !Number.isFinite(v) ||
      ("minimum" in r && v < r.minimum) ||
      ("maximum" in r && v > r.maximum) ||
      ("exclusiveMinimum" in r && v <= r.exclusiveMinimum) ||
      ("exclusiveMaximum" in r && v >= r.exclusiveMaximum)
    )
      throw Error(k + " is outside its allowed range");
  }
  if (g.railMin >= g.railMax) throw Error("Rail end must be above rail start");
}

function angles(g: Layout, x: number) {
  const r = Math.hypot(x, g.rackY);
  if (r <= eps) return [0, 0];
  const centre = Math.atan2(x, -g.rackY);
  const cosine = (g.arm ** 2 + r ** 2 - g.rod ** 2) / (2 * g.arm * r);
  const delta = Math.acos(Math.max(-1, Math.min(1, cosine)));
  return [wrap(centre - delta), wrap(centre + delta)];
}
function headings(g: Layout, side: number, travel: number[]) {
  const base = side * (g.rack - g.pivot);
  const inner = Math.abs(g.arm - g.rod),
    outer = g.arm + g.rod;
  function solve(x: number) {
    const r = Math.hypot(x, g.rackY);
    if (r < inner - eps || r > outer + eps) return "Unreachable";
    if (r <= eps) return "Ambiguous";
    if (r - inner <= eps || outer - r <= eps) return "Singular";
    return angles(g, x);
  }
  const centre = solve(base);
  const result = new Map<number, number | string>();
  if (
    typeof centre === "string" ||
    Math.abs(Math.abs(centre[0]) - Math.abs(centre[1])) < eps
  ) {
    for (const d of travel)
      result.set(
        d,
        (typeof centre === "string" ? centre : "Ambiguous") + " at centre",
      );
    return result;
  }
  const branch = Math.abs(centre[1]) < Math.abs(centre[0]) ? 1 : 0;
  result.set(0, centre[branch]);
  for (const direction of [-1, 1]) {
    let previous = base,
      angle = centre[branch],
      blocked = false;
    for (const d of direction < 0 ? [...travel].reverse() : travel) {
      if (d * direction <= 0) continue;
      const x = base + d,
        pair = solve(x);
      if (previous * x <= 0 && Math.abs(g.rackY) <= inner + eps) blocked = true;
      if (typeof pair === "string") {
        blocked = true;
        result.set(d, pair);
      } else if (blocked) result.set(d, "Disconnected from centre");
      else {
        angle += wrap(pair[branch] - angle);
        result.set(d, angle);
      }
      previous = x;
    }
  }
  return result;
}

function wheel(
  g: Layout,
  d: number,
  side: number,
  heading: number | string,
): Wheel {
  const rack = side * g.rack + d;
  const x = side * g.pivot;
  const a =
    typeof heading === "number"
      ? heading
      : angles(g, rack - x).sort(
          (a, b) => Math.abs(a) - Math.abs(b) || side * (a - b),
        )[0];
  const c = Math.cos(a),
    s = Math.sin(a);
  const cx = x + side * g.offset * c,
    cy = side * g.offset * s;
  const hole: Point = [x + g.arm * s, -g.arm * c];
  const outline: Point[] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => [
    cx + (i * g.width * c - j * g.diameter * s) / 2,
    cy + (i * g.width * s + j * g.diameter * c) / 2,
  ]);
  const w: Wheel = {
    angle: (a * 180) / Math.PI,
    centre: [cx, cy],
    hole,
    outline,
  };
  if (typeof heading === "string") {
    const dx = hole[0] - rack,
      dy = hole[1] - g.rackY,
      l = Math.hypot(dx, dy);
    if (Math.abs(l - g.rod) > eps)
      w.rodEnd = [
        rack + g.rod * (l ? dx / l : side),
        g.rackY + g.rod * (l ? dy / l : 0),
      ];
  }
  return w;
}

// Clip a convex tyre polygon to the four rail edges. Positive area
// distinguishes penetration from two edges just touching.
function overlap(tyre: Point[], rail: Point[]) {
  let polygon = tyre;
  for (let i = 0; i < 4; i++) {
    const axis = i % 2,
      bound = rail[i < 2 ? 0 : 2][axis],
      sign = i < 2 ? 1 : -1;
    const next: Point[] = [];
    let a = polygon[polygon.length - 1];
    for (const b of polygon) {
      const inside = (b[axis] - bound) * sign >= 0;
      if (inside !== (a[axis] - bound) * sign >= 0) {
        const t = (bound - a[axis]) / (b[axis] - a[axis]);
        next.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
      if (inside) next.push(b);
      a = b;
    }
    if (next.length < 3) return false;
    polygon = next;
  }
  let twiceArea = 0;
  const [x, y] = polygon[0];
  for (let i = 2; i < polygon.length; i++) {
    const a = polygon[i - 1],
      b = polygon[i];
    twiceArea += (a[0] - x) * (b[1] - y) - (a[1] - y) * (b[0] - x);
  }
  return Math.abs(twiceArea) > 2 * eps;
}
function clearances(wheels: Wheel[], rails: Point[][]) {
  let best = Infinity,
    tyre = 0,
    rail = 0,
    line: Point[] = [];
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      const outline = wheels[i].outline,
        r = rails[j];
      if (overlap(outline, r))
        return { status: "Overlap" as const, gap: 0, tyre: i, rail: j };
      // For disjoint rectangles, a closest pair includes at least one vertex.
      for (const flip of [false, true]) {
        const boundary = flip ? outline : r;
        for (const p of flip ? r : outline)
          for (let k = 0; k < 4; k++) {
            const a = boundary[k],
              b = boundary[(k + 1) % 4];
            const dx = b[0] - a[0],
              dy = b[1] - a[1];
            const t = Math.max(
              0,
              Math.min(
                1,
                ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy),
              ),
            );
            const x = a[0] + dx * t,
              y = a[1] + dy * t;
            const dist = (x - p[0]) ** 2 + (y - p[1]) ** 2;
            if (dist < best) {
              best = dist;
              tyre = i;
              rail = j;
              line = flip ? [[x, y], p] : [p, [x, y]];
            }
          }
      }
    }
  return best <= eps ** 2
    ? { status: "Touching" as const, gap: 0, tyre, rail }
    : { status: "Clear" as const, gap: Math.sqrt(best), tyre, rail, line };
}

export function browserSweep(g: Layout, at?: number): Pose[] {
  validate(g);
  if (at !== undefined && (at < g.low || at > g.high))
    throw Error("Rack travel outside the configured limits");
  const samples = new Set([g.low, g.low / 2, 0, g.high / 2, g.high]);
  for (let n = Math.ceil(g.low * 10); n <= Math.floor(g.high * 10); n++)
    samples.add(n / 10);
  if (at !== undefined) samples.add(at);
  const travel = [...samples]
    .filter(
      (d) => at === undefined || (d >= Math.min(at, 0) && d <= Math.max(at, 0)),
    )
    .sort((a, b) => a - b);
  const sides = [-1, 1],
    solutions = sides.map((side) => headings(g, side, travel));
  const rails: Point[][] = [g.leftX, g.rightX].map((x) => [
    [x, g.railMin],
    [x + g.railWidth, g.railMin],
    [x + g.railWidth, g.railMax],
    [x, g.railMax],
  ]);
  return (at === undefined ? travel : [at]).map((d) => {
    const errors: string[] = [];
    const wheels = sides.map((side, i) => {
      const heading = solutions[i].get(d)!;
      if (typeof heading === "string")
        errors.push((i ? "Right" : "Left") + " · " + heading);
      return wheel(g, d, side, heading);
    });
    // Like the Python API, an invalid pose exposes only preview geometry.
    if (errors.length)
      return { d, error: errors.join(" / "), preview: wheels } as Pose;
    return { d, wheels, ...clearances(wheels, rails) };
  });
}
