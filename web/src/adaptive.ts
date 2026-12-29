import { config, linkage, type Corner } from "./suspension";
import {
  contour,
  rangeAt,
  rect,
  contains,
  overlaps,
  outlineError,
  holes,
  margin,
} from "./outline";
import {
  deckPose,
  hardwareScale,
  servo,
  rad,
  type Vehicle,
  type LabProps,
} from "./vehicle";
import type { Layout, Point } from "./model";
import { transmission } from "./transmission";

// Each package stores centre X/Y, full width and length, and its highest Z.
export function equipment(v: Vehicle, g: Layout) {
  const pose = deckPose(v),
    s = hardwareScale(v),
    drive = transmission(v, g);
  const items: { label: string; box: number[]; mounted: boolean }[] = [];
  function fixed(
    label: string,
    x: number,
    y: number,
    w: number,
    l: number,
    h: number,
  ) {
    const z = Math.max(pose.at(y - l / 2), pose.at(y + l / 2)) + h;
    items.push({ label, box: [x, y, w, l, z], mounted: true });
  }
  fixed(
    "Servo",
    v.servoX + v.servoW / 4,
    v.servoY,
    v.servoW + 6 * s,
    v.servoD,
    v.servoH + 5 * s,
  );
  fixed("Battery", v.packX, v.packY, v.packW + s, v.packL, v.packH + s);
  if (v.kiosk) {
    fixed("ESC", v.escX, v.escY, v.escW, v.escL, v.escH);
    fixed("OpenIPC", v.vtxX, v.vtxY, v.vtxW, v.vtxL, v.vtxH);
  } else
    fixed(
      "ESC",
      v.deck / 2 - 14 * s,
      -v.wheelbase * 0.48,
      24 * s,
      34 * s,
      19 * s,
    );
  function cylinder(
    label: string,
    [x, y, z]: number[],
    l: number,
    d: number,
    axis = drive.axis,
  ) {
    const [w, length, h] = axis.map(
      (a) => Math.abs(a) * l + Math.sqrt(Math.max(0, 1 - a * a)) * d,
    );
    items.push({ label, box: [x, y, w, length, z + h / 2], mounted: false });
  }
  for (const m of drive.motors) {
    cylinder("Motor", m.motor, v.motorL, v.motorD);
    cylinder("Pinion", m.pinion, 4 * s, (v.pinion + 2) * v.module);
  }
  cylinder("Spur", drive.spur, 4 * s, (v.spur + 2) * v.module);
  cylinder(
    "Output",
    drive.output,
    drive.caseWidth,
    drive.caseDiameter,
    [1, 0, 0],
  );
  return items;
}
export function withEquipment(v: Vehicle, g: Layout) {
  return v.chassis?.mode === "Adaptive fit" && !v.packages
    ? { ...v, packages: equipment(v, g).map((e) => e.box) }
    : v;
}
// The loft bridges recesses. Retain the axle and bumper profiles beyond the
// deck ends and ease the local target over a configurable shoulder length.
export function envelopeAt(v: Vehicle, y: number, styled: number) {
  const c = v.chassis;
  if (!c || c.mode === "Independent") return { width: styled, belt: 0 };
  const p = contour(v),
    pad = c.side + v.wall + 2;
  const reach = Math.max(1, c.smooth);
  let side = 0,
    blend = 0,
    belt = 0;
  const [lo, hi] = rangeAt(p, y);
  if (Number.isFinite(lo)) {
    side = Math.max(-lo, hi) + pad;
    blend = 1;
  }
  for (const [x, station] of p) {
    const weight = Math.max(0, 1 - Math.abs(y - station) / reach);
    side = Math.max(side, (Math.abs(x) + pad) * weight);
    blend = Math.max(blend, weight);
  }
  const formula = v.bodyStyle === "Formula 1";
  const axle = Math.min(
    Math.abs(y),
    Math.abs(y + v.wheelbase),
    Math.abs(y + v.wheelbase + (v.tagGap || 0)),
  );
  const fender = formula ? 0 : Math.max(0, Math.min(1, 2 - axle / v.arch));
  const fit = blend * (1 - fender);
  let width = Math.max(
    side,
    styled * (1 - fit) +
      (styled * (formula ? 0.43 : 0.58) + side * (formula ? 0.57 : 0.42)) * fit,
  );
  if (c.mode === "Adaptive fit") {
    for (const [x, cy, w, l, z] of v.packages ?? []) {
      const outside = Math.max(0, Math.abs(y - cy) - l / 2 - c.side - v.wall);
      const f = Math.max(0, 1 - outside / reach);
      width = Math.max(width, (Math.abs(x) + w / 2 + pad) * f);
      belt = Math.max(belt, (z + c.top + c.cable + v.wall) * f);
    }
    if (c.build === "Double deck" || c.build === "Bathtub")
      belt = Math.max(
        belt,
        (v.clearance + 2 * v.thickness + c.height + c.top + v.wall) * blend,
      );
  }
  return { width, belt };
}

export function hull(points: Point[]): Point[] {
  const sorted = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  function half(seq: Point[]) {
    const h: Point[] = [];
    for (const p of seq) {
      while (h.length > 1) {
        const a = h[h.length - 2],
          b = h[h.length - 1];
        if ((b[0] - a[0]) * (p[1] - a[1]) > (b[1] - a[1]) * (p[0] - a[0]))
          break;
        h.pop();
      }
      h.push(p);
    }
    return h.slice(0, -1);
  }
  return [...half(sorted), ...half(sorted.reverse())];
}
// Conservative top-view projection of steering plus camber, toe and
// lateral upright displacement through bump and droop.
export function wheelZones(lab: LabProps) {
  const { v, g, rows, workshop } = lab;
  function sweep(corner: Corner, sign: number, front: boolean) {
    const setup =
      workshop.suspension === false ? null : config(workshop, corner);
    const poses = setup
      ? Array.from({ length: 9 }, (_, i) =>
          linkage(setup, -setup.droop + ((setup.bump + setup.droop) * i) / 8),
        ).filter((p) => !p.invalid)
      : [];
    const shift = poses.map((p) => sign * p.dx);
    const lean = Math.max(
      0,
      ...poses.map(
        (p) => (Math.abs(Math.sin(p.camber * rad)) * g.diameter) / 2,
      ),
    );
    const inner = Math.min(0, ...shift) - lean,
      outer = Math.max(0, ...shift) + lean;
    const cx = sign * (front ? g.pivot : v.track / 2),
      cy = front ? 0 : -v.wheelbase;
    const pivot = front ? cx : cx - sign * 8 * hardwareScale(v);
    const samples = front
      ? rows.flatMap((r) => r.wheels?.[sign < 0 ? 0 : 1]?.outline ?? [])
      : rect(cx, cy, g.width, g.diameter);
    const toe = sign * (setup?.toe ?? 0) * rad;
    return hull(
      samples.flatMap(([x, y]): Point[] => {
        const a =
            pivot + (x - pivot) * Math.cos(toe) - (y - cy) * Math.sin(toe),
          b = cy + (x - pivot) * Math.sin(toe) + (y - cy) * Math.cos(toe);
        return [
          [a + inner, b],
          [a + outer, b],
        ];
      }),
    );
  }
  const fronts = [sweep("FL", -1, true), sweep("FR", 1, true)].filter(
    (p) => p.length >= 3,
  );
  const rear = [sweep("RL", -1, false), sweep("RR", 1, false)];
  if (v.tagGap)
    for (const s of [-1, 1])
      rear.push(
        rect((s * v.track) / 2, -v.wheelbase - v.tagGap, g.width, g.diameter),
      );
  return { fronts, rear };
}
export function steeringZones({ v, g, rows }: LabProps) {
  const poses = Array.from({ length: 41 }, (_, i) =>
    servo(v, g, i * 5 - 100, rows),
  ).filter((p) => !p.error);
  const horn = hull([
    [v.servoX, v.servoY],
    ...poses.map((s): Point => [s.x, s.y]),
  ]);
  const arms = [-1, 1].map((sign) =>
    hull(
      rows.flatMap((r) => {
        const w = r.wheels?.[sign < 0 ? 0 : 1];
        return w
          ? [
              w.hole,
              [sign * g.pivot, 0] as Point,
              [sign * g.rack + r.d, g.rackY] as Point,
            ]
          : [];
      }),
    ),
  );
  return [horn, ...arms].filter((z) => z.length >= 3);
}
export function chassisChecks(lab: LabProps) {
  const { v, g } = lab,
    c = v.chassis;
  if (!c) return [];
  const p = contour(v),
    error = outlineError(v);
  const { fronts, rear } = wheelZones(lab);
  const parts = equipment(v, g),
    unsupported = parts.filter(
      ({ mounted, box: [x, y, w, l] }) =>
        mounted && !contains(p, rect(x, y, w, l)),
    );
  const clashes = [...fronts, ...rear].filter((z) => overlaps(p, z, c.tyre));
  const pinch = holes(v, p).some(
    ([x, y, r]) => margin(p, [x, y]) < r + 2 * c.edge,
  );
  const frame = c.build === "Ladder" || c.build === "Perimeter";
  const top = c.build === "Double deck";
  const battery = rect(v.packX, v.packY, v.packW, v.packL);
  const pads = ["front", "rear"]
    .filter((e) => v[e === "front" ? "frontMount" : "rearMount"] !== "none")
    .flatMap((e) => {
      const y =
        (-v.wheelbase * (e === "front" ? v.frontStation : v.rearStation)) / 100;
      const [lo, hi] = rangeAt(p, y);
      return [-1, 1].map((s) =>
        rect(
          s * (Math.min(-lo, hi) - v.beamSize / 2 - hardwareScale(v)),
          y,
          v.beamSize,
          v.beamSize,
        ),
      );
    });
  const trapped = top || pads.some((q) => overlaps(q, battery, c.edge));
  const spans = p.map(([, y]) => y);
  const outside =
    Math.min(...spans) <
      -v.wheelbase - (v.formulaTail || v.overhang + v.rearExtra) + v.wall ||
    Math.max(...spans) > v.overhang - v.wall;
  return [
    {
      label: "Deck outline",
      pass: !error,
      info: error || p.length + " perimeter points",
    },
    {
      label: "Screw edges",
      pass: !pinch,
      info: pinch
        ? "Less than double the edge allowance"
        : "Clear of the deck perimeter",
    },
    {
      label: "Deck support",
      pass: !frame && !unsupported.length,
      info: frame
        ? "Check contact pads over frame openings"
        : unsupported.map((a) => a.label).join(", ") ||
          "Case footprints within outline",
    },
    {
      label: "Battery access",
      pass: !trapped,
      info: trapped
        ? "Remove upper deck or move mount feet before lifting the pack"
        : "No mount feet in vertical exit path",
    },
    ...(top
      ? [
          {
            label: "Upper deck",
            pass: parts.every(
              (e) =>
                !e.mounted || e.box[4] < v.clearance + v.thickness + c.height,
            ),
            info: "Compare rise with installed case heights",
          },
        ]
      : []),
    {
      label: "Tyre sweep / deck",
      pass: fronts.length === 2 && !clashes.length,
      info:
        fronts.length < 2
          ? "Steering sweep unavailable"
          : clashes.length
            ? clashes.length + " wheel zones reach the deck or clearance band"
            : "Clear in sampled plan views",
    },
    {
      label: "Shell ends",
      pass: !outside,
      info: outside
        ? "Increase overhang or shorten the deck"
        : "Deck between bumpers",
    },
  ];
}
