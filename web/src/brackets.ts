import { contour, rangeAt } from "./outline";
import * as T from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import { deckPose, hardwareScale, type LabProps } from "./vehicle";
import { fixedHub, type Corner } from "./suspension";

export type BracketPart = "Slotted plate" | "Rail block";

// A vertical sliding face keeps the hubs upright. Two transverse clamp
// bolts prevent the yoke from swivelling. The block seats on a pitched rail.
export function bracket({ v, g }: LabProps, corner: Corner) {
  const front = corner[0] === "F",
    sign = corner[1] === "R" ? 1 : -1;
  const unit = hardwareScale(v);
  const pose = deckPose(v);
  const y = front ? 0 : -v.wheelbase + 16 * unit;
  const [lo, hi] = rangeAt(contour(v), y);
  const width =
    v.chassis && hi > lo ? Math.max(4 * unit, 2 * Math.min(-lo, hi)) : v.deck;
  const rail = front
    ? sign * ((sign < 0 ? g.leftX : g.rightX) + g.railWidth / 2)
    : width * 0.36;
  const hub = front ? g.pivot : v.track / 2 - 8 * unit;
  const inner = rail - (front ? g.railWidth / 2 : 3 * unit);
  // The sliding plate must clear the outer edge of its supporting beam.
  const edge = front ? rail + g.railWidth / 2 : width * 0.45;
  const face = Math.max(inner + 5 * unit, edge + unit, hub - 22 * unit);
  const depth = 3 * unit;
  const half = 9 * unit,
    pitch = 5.5 * unit,
    radius = 1.6 * unit;
  const travel = front ? v.frontSlot : v.rearSlot;
  const seat = pose.at(y, v.thickness + (front ? 6 : 4) * unit);
  const bolt = seat + 5 * unit + Math.abs(pose.slope) * half;
  const reach = (fixedHub.upright * unit) / 2 + 3 * unit;
  const bottom = Math.min(
    g.diameter / 2 - reach,
    bolt - travel / 2 - 3.5 * unit,
  );
  const top = Math.max(g.diameter / 2 + reach, bolt + travel / 2 + 3.5 * unit);
  const issue =
    face + depth + 4 * unit >= hub || inner <= 0
      ? "Insufficient space between rail and hub"
      : bottom <= 0
        ? "Plate reaches the ground"
        : front && (g.railMin > -half || g.railMax < half)
          ? "Front rail misses bracket"
          : "";
  return {
    sign,
    y,
    face,
    inner,
    depth,
    half,
    pitch,
    radius,
    travel,
    seat,
    bolt,
    bottom,
    top,
    slope: pose.slope,
    unit,
    issue,
  };
}

// Draw the YZ profile flat for printing. The assembly cycles XYZ to YZX.
export function bracketGeometry(
  b: ReturnType<typeof bracket>,
  kind: BracketPart,
) {
  const plate = kind === "Slotted plate";
  const half = b.half,
    low = plate ? b.bottom : b.seat;
  const rise = plate ? 0 : b.slope * half;
  const high = plate ? b.top : b.bolt + 3.5 * b.unit;
  const outline = new T.Shape([
    new T.Vector2(-half, low - rise),
    new T.Vector2(half, low + rise),
    new T.Vector2(half, high),
    new T.Vector2(-half, high),
  ]);
  for (const y of [-b.pitch, b.pitch]) {
    const hole = new T.Path();
    if (plate) {
      hole.absarc(y, b.bolt + b.travel / 2, b.radius, 0, Math.PI, false);
      hole.absarc(
        y,
        b.bolt - b.travel / 2,
        b.radius,
        Math.PI,
        2 * Math.PI,
        false,
      );
    } else hole.absarc(y, b.bolt, b.radius, 0, 2 * Math.PI, false);
    outline.holes.push(hole);
  }
  return new T.ExtrudeGeometry(outline, {
    depth: plate ? b.depth : b.face - b.inner,
    bevelEnabled: false,
    curveSegments: 12,
  });
}

export function bracketSTL(lab: LabProps, corner: Corner, kind: BracketPart) {
  const geo = bracketGeometry(bracket(lab, corner), kind);
  const mesh = new T.Mesh(geo);
  const data = new STLExporter().parse(mesh, { binary: true });
  geo.dispose();
  [mesh.material].flat().forEach((m) => m.dispose());
  return data.buffer;
}
