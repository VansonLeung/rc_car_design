import type { Point } from "./model";
import type { Vehicle } from "./vehicle";
import { cad } from "./mountCad";
import { overlaps, contour, holes, margin, problem, vertices } from "./outline";

// Custom decks are constructed at reference scale like the other printable parts.
export type DeckPiece =
  | "Complete deck"
  | "Front module"
  | "Centre module"
  | "Rear module"
  | "Upper deck"
  | "Reinforcement";
export function pieces(v: Vehicle): DeckPiece[] {
  const b = v.chassis?.build;
  return [
    "Complete deck",
    ...((b === "Modular"
      ? ["Front module", "Centre module", "Rear module"]
      : b === "Double deck"
        ? ["Upper deck"]
        : b === "Ribbed" || b === "Bathtub"
          ? ["Reinforcement"]
          : []) as DeckPiece[]),
  ];
}
export function designedDeck(v: Vehicle, piece: DeckPiece = "Complete deck") {
  const c = v.chassis!,
    p = contour(v),
    t = v.thickness,
    h = c.height,
    r = c.rib;
  const error = problem(vertices(v)) || problem(p, true);
  if (error) throw Error(error);
  const drills = holes(v, p).filter(
    ([x, y, r]) => margin(p, [x, y]) > r + 0.0001,
  );
  return cad(
    ({
      clean,
      polygon,
      prism,
      offset,
      box,
      cylinder,
      union,
      cut,
      intersect,
      geometry,
      shift,
    }) => {
      const path = polygon(p),
        sheet = prism(path, t);
      const ring = (width: number, height: number) => {
        const inner = offset(path, -width);
        const outer = prism(path, height);
        return inner.isEmpty() ? outer : cut(outer, prism(inner, height));
      };
      const frame = c.build === "Ladder" || c.build === "Perimeter";
      const raised = c.build === "Ribbed" || c.build === "Bathtub";
      const railH = frame ? t : h;
      let base = sheet;
      if (frame || raised) {
        const border = ring(frame ? Math.max(10, r) : r, railH);
        const grid = [border];
        if (c.build === "Ribbed" || c.build === "Ladder") {
          const mask = prism(path, railH);
          const bars = [0.17, 0.39, 0.61, 0.83].map((f) =>
            box(5000, r, railH, 0, -v.wheelbase * f),
          );
          if (c.build === "Ribbed") bars.push(box(r, 5000, railH));
          grid.push(intersect(mask, union(...bars)));
        }
        const ribs = union(...grid);
        if (piece === "Reinforcement") return geometry(clean(ribs));
        base = frame ? ribs : union(sheet, shift(ribs, 0, 0, t));
      }
      if (c.build === "Double deck" || c.bosses || frame) {
        const lift =
          c.build === "Double deck" ? h : c.bosses ? Math.min(6, h) : 0;
        const pillars = drills.map(([x, y, d]) =>
          cylinder(2 * d + Math.max(4, r * 2), t + lift, x, y),
        );
        if (pillars.length)
          base = union(
            base,
            intersect(prism(path, t + lift), union(...pillars)),
          );
      }
      if (piece === "Upper deck") base = sheet;
      const tools = drills.map(([x, y, d]) =>
        cylinder(2 * d, t + h + 2, x, y, -1),
      );
      if (tools.length) base = cut(base, ...tools);
      if (piece.endsWith("module")) {
        const a = -v.wheelbase * 0.3,
          b = -v.wheelbase * 0.72;
        const [lo, hi] =
          piece === "Front module"
            ? [a, 2500]
            : piece === "Rear module"
              ? [-2500, b]
              : [b, a];
        base = intersect(
          base,
          box(5000, hi - lo, h + t + 2, 0, (lo + hi) / 2, -1),
        );
      }
      return geometry(clean(base));
    },
  );
}
export function trim(p: Point[], zones: Point[][], pad: number) {
  return cad(({ polygon, offset, subtract, simplify }) => {
    let result = polygon(p);
    for (const zone of zones) {
      // Reduce dense steering sweeps to editable contours. Allow for the
      // chord error and verify the final clearance against the full sweep.
      if (!overlaps(p, zone, pad)) continue;
      result = subtract(
        result,
        simplify(offset(polygon(zone), pad + 0.16), 0.08),
      );
    }
    const loops = result.toPolygons();
    if (loops.length !== 1)
      throw Error("Trim would split the deck or create an internal hole.");
    const next = loops[0].map(([x, y]): Point => [
      +x.toFixed(3),
      +y.toFixed(3),
    ]);
    const error = problem(next);
    if (error) throw Error(error);
    if (zones.some((z) => overlaps(next, z, pad)))
      throw Error(
        "Trim needs more clearance. Narrow the nose or adjust the front vertices.",
      );
    return next;
  });
}
