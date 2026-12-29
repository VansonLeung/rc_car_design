import { envelopeAt, withEquipment } from "./adaptive";
import { contour } from "./outline";
import { formulaSection, tail } from "./formula";
import * as T from "three";
import type { Vehicle } from "./vehicle";
import type { Layout } from "./model";
// Cross sections run from the driver's left sill over the roof to the right sill.
// The inner skin ends one wall thickness short of each bumper. Joining the
// lower edges and closing both ends leaves an open underside with a solid rim.
export function skin(g: Layout, v: Vehicle) {
  v = withEquipment(v, g);
  const w = v.bodyW / 2,
    L = v.wheelbase,
    t = v.wall;
  const start = -L - tail(v),
    end = v.overhang;
  const positions: number[] = [],
    indices: number[] = [],
    shades: number[] = [];
  const bus = v.bodyStyle === "KMB",
    van = v.bodyStyle === "Hiace",
    defender = v.bodyStyle === "Defender",
    formula = v.bodyStyle === "Formula 1";
  const axles = v.tagGap ? [0, -L, -L - v.tagGap] : [0, -L];
  const cuts = new Set([start, end, ...axles]);
  if (v.chassis && v.chassis.mode !== "Independent") {
    for (const [, y] of contour(v)) cuts.add(y);
    for (const [, y, , l] of v.packages ?? [])
      for (const sign of [-1, 1])
        cuts.add(y + sign * (l / 2 + v.chassis.side + t));
  }
  const cockpit = formula && !v.kiosk;
  const slot = formula || (v.kiosk && v.bodyStyle === "Drift");
  const halfSlot = cockpit ? Math.min(24, L * 0.07) : 4;
  const cameraY = (-L * v.cabin) / 100;
  if (formula) for (const f of [0.83, 0.9, 1]) cuts.add(-L * f);
  if (slot) {
    cuts.add(cameraY - halfSlot);
    cuts.add(cameraY + halfSlot);
  }
  const count = bus ? 15 : formula ? 13 : slot ? 11 : 9,
    slotEdge = (count - 3) / 2,
    stride = count * 2;
  const unit = (n: number) => Math.min(1, Math.max(0, n));
  const windscreen = defender
    ? L * (0.44 - v.cabin / 100) + L * 0.1
    : end * 0.94 + L * (0.44 - v.cabin / 100);
  const rake = defender ? L * 0.12 : L * 0.18;
  for (const y of [windscreen, windscreen - rake])
    if (van || defender) cuts.add(y);
  // Include a nearly vertical wall at both ends of each wheel opening.
  for (const axle of axles)
    for (const sign of [-1, 1]) {
      for (const r of [v.arch, v.arch + 0.3]) {
        const y = axle + sign * r;
        if (y > start + t && y < end - t) cuts.add(y);
      }
    }
  for (let i = 1; i < 60; i++) cuts.add(start + ((end - start) * i) / 60);
  for (const axle of axles)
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
    const distance = Math.min(...axles.map((a) => Math.abs(y - a)));
    const arch =
      distance <= v.arch + 1e-6
        ? Math.sqrt(Math.max(0, v.arch ** 2 - distance ** 2)) + g.diameter / 2
        : v.sill;
    const bottom = Math.max(v.sill, arch);
    const bumper = Math.max(0, y, -L - y) / v.overhang;
    const hood =
      Math.max(g.diameter / 2 + v.arch + 7, v.sill + 12) - bumper ** 3 * 8;
    const target = envelopeAt(v, y, w * (1 - 0.085 * bumper ** 5));
    const waist = Math.max(bottom + 6, hood, target.belt);
    const slope = Math.min(
      1,
      Math.max(0, (0.397 - pitch(y)) / (aft ? 0.18 : 0.23)),
    );
    const roof = waist + 4 + Math.max(0, v.roof - waist - 4) * slope;
    const width = target.width;
    const inset = inner ? t : 0;
    const a = width - inset,
      b = width * 0.92 - inset,
      c = width * (0.84 - 0.17 * slope) - inset;
    let path = [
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
    if (bus || van || defender) {
      const level = bus ? 1 : unit((windscreen - y) / rake);
      const belt = Math.max(
        target.belt,
        bottom + 6,
        v.roof * (bus ? 0.31 : defender ? 0.61 : 0.54),
      );
      const top = belt + 5 + level * (v.roof - belt - 5);
      const side =
        envelopeAt(
          v,
          y,
          w * (1 - (bus ? 0.014 : 0.04) * Math.min(bumper, 1) ** 4),
        ).width - inset;
      const shoulder = side * (bus ? 0.995 : 0.97);
      const corner = side * (bus ? 0.955 : defender ? 0.84 : 0.89);
      const left = [
        [-side + 2, bottom],
        [-side, belt - inset],
        ...(bus
          ? [
              [-side + 0.3, top * 0.52 - inset],
              [-side + 0.6, top * 0.62 - inset],
              [-side + 1, top * 0.91 - inset],
            ]
          : []),
        [-shoulder, top - 3 - inset],
        [-corner, top - 1 - inset],
      ];
      path = [
        ...left,
        [0, top - inset],
        ...left
          .slice()
          .reverse()
          .map(([x, z]) => [-x, z]),
      ];
    }
    if (formula) {
      const { top, left } = formulaSection(v, y, inset);
      path = [
        ...left,
        [0, top - inset],
        ...left
          .slice()
          .reverse()
          .map(([x, z]) => [-x, z]),
      ];
    }
    if (slot) {
      // Split the crown at the cockpit rim or the camera cable slot.
      const [x, z] = path[slotEdge - 1],
        centre = path[slotEdge];
      const half = Math.min(cockpit ? 14 : 5, Math.abs(x) * 0.78);
      const lip = centre[1] + ((z - centre[1]) * half) / Math.abs(x) + 0.03;
      path.splice(slotEdge, 1, [-half, lip], centre, [half, lip]);
    }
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
      for (let k = 0; k < count - 1; k++) {
        const a = outer + k,
          b = inner + k;
        const edge = Math.min(k, count - 2 - k);
        const panel = (mid - start) / (end - start);
        let glass =
          edge === 2
            ? h < 0.353 && h > 0.015
            : edge === 3 &&
              h > (mid < (-L * v.cabin) / 100 ? 0.221 : 0.17) &&
              h < 0.38;
        if (slot && edge === 4)
          glass = h > (mid < cameraY ? 0.221 : 0.17) && h < 0.38;
        if (bus)
          glass =
            (edge === 1 || edge === 3) &&
            panel > 0.024 &&
            panel < 0.98 &&
            (panel * 10) % 1 > 0.085;
        if (van || defender)
          glass =
            (edge === 1 &&
              mid < windscreen - rake &&
              panel > 0.04 &&
              (panel * 4) % 1 > 0.07) ||
            (edge >= 2 && mid < windscreen && mid > windscreen - rake);
        if (formula) {
          const u = -mid / L;
          glass =
            (edge >= 3 && h < 0.078) ||
            (edge === 2 && u > 0.18 && u < 0.25) ||
            (edge === 1 && (u < 0.22 || u > 0.77)) ||
            edge === 0;
        }
        if (slot && Math.abs(mid - cameraY) < halfSlot) {
          if (k === slotEdge) quad(a - stride, a, b, b - stride, 2);
          if (k === slotEdge + 2) quad(a - stride, b - stride, b, a, 2);
          if (k === slotEdge || k === slotEdge + 1) {
            if (Math.abs(ys[i - 1] - cameraY + halfSlot) < 0.001)
              quad(a - stride, b - stride, b - stride + 1, a - stride + 1, 2);
            if (Math.abs(y - cameraY - halfSlot) < 0.001)
              quad(a, a + 1, b + 1, b, 2);
            continue;
          }
        }
        quad(a - stride, a, a + 1, a - stride + 1, glass ? 1 : 0);
        quad(b - stride, b - stride + 1, b + 1, b, 2);
      }
      quad(outer - stride, inner - stride, inner, outer, 2);
      const last = outer + count - 1;
      quad(last - stride, last, last + count, last - count, 2);
    }
    if (i === 0 || i === ys.length - 1) {
      for (const [base, flip] of [
        [outer, 0],
        [inner, 1],
      ]) {
        const vertices = Array.from(
          { length: count },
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
      if (i) quad(outer, inner, inner + count - 1, outer + count - 1, 2);
      else quad(outer, outer + count - 1, inner + count - 1, inner, 2);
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
