import type { Vehicle } from "./vehicle";
import type { Layout } from "./model";
type XYZ = [number, number, number];
const rad = Math.PI / 180;
function move(a: XYZ, axis: XYZ, length: number): XYZ {
  return [
    a[0] + axis[0] * length,
    a[1] + axis[1] * length,
    a[2] + axis[2] * length,
  ];
}

// Both gears use a common shaft direction. The bevel option turns the
// drive into the rear axle, leaving the motor and spur mutually parallel.
export function transmission(
  v: Vehicle,
  g: Layout,
  facePinion = 40 / (v.modelScale || 10),
  faceSpur = 40 / (v.modelScale || 10),
) {
  const scale = 10 / (v.modelScale || 10);
  const angle = v.motorTilt * rad,
    s = Math.sin(angle),
    c = Math.cos(angle);
  const bevel = v.mount === "bevel";
  const axis: XYZ = bevel ? [0, c, s] : [v.mount === "right" ? -1 : 1, 0, 0];
  const horizontal: XYZ = bevel ? [1, 0, 0] : [0, 1, 0];
  const vertical: XYZ = bevel ? [0, -s, c] : [0, 0, 1];
  const output: XYZ = [v.driveX, -v.wheelbase, g.diameter / 2];
  const spur = move(output, axis, bevel ? v.gearPlane : -v.gearPlane);
  const centres = ((v.spur + v.pinion) * v.module) / 2;
  const spacing = Math.max(0.01, centres + v.centreTrim);
  const clock =
    v.gearClock * rad +
    Math.asin(Math.max(-1, Math.min(1, v.motorZ / spacing)));
  const motors = Array.from({ length: v.motorCount }, (_, index) => {
    const angle = clock + index * v.motorSpread * rad;
    const across = spacing * Math.cos(angle),
      rise = spacing * Math.sin(angle);
    const pinion = move(
      move(move(spur, horizontal, across), vertical, rise),
      axis,
      v.pinionShift,
    );
    const face = move(pinion, axis, 5 * scale);
    const motor = move(face, axis, v.motorL / 2);
    const motorEnd = move(face, axis, v.motorL);
    return { across, rise, pinion, face, motor, motorEnd };
  });
  const envelope = axis.map(
    (x) =>
      (Math.abs(x) * v.motorL) / 2 +
      (Math.sqrt(Math.max(0, 1 - x * x)) * v.motorD) / 2,
  ) as XYZ;
  const lowestGear = (centre: XYZ, teeth: number, width: number) =>
    centre[2] -
    (((teeth + 2) * v.module) / 2) * Math.sqrt(Math.max(0, 1 - axis[2] ** 2)) -
    (Math.abs(axis[2]) * width) / 2;
  const spurBottom = lowestGear(spur, v.spur, faceSpur),
    pinionBottom = Math.min(
      ...motors.map((m) => lowestGear(m.pinion, v.pinion, facePinion)),
    );
  const open = v.differential === "open";
  const caseWidth = open ? v.diffWidth : 14 * scale,
    caseDiameter = open ? v.diffDiameter : 12 * scale;
  // Keep the articulating part of the shaft outboard of the spur.
  const end = (side: string) =>
    Math.max(caseWidth / 2, v.mount === side ? v.gearPlane + faceSpur / 2 : 0) +
    4 * scale;
  const left = move(output, [1, 0, 0], -end("left"));
  const right = move(output, [1, 0, 0], end("right"));
  return {
    axis,
    output,
    spur,
    motors,
    ...motors[0],
    envelope,
    centres,
    spacing,
    bevel,
    spurBottom,
    pinionBottom,
    open,
    caseWidth,
    caseDiameter,
    left,
    right,
  };
}
export function motorConflict(v: Vehicle, spacing: number) {
  if (v.motorCount === 2) {
    const distance = 2 * spacing * Math.sin((v.motorSpread * rad) / 2);
    if (distance < v.motorD) return "Motor cans overlap";
    if (distance < (v.pinion + 2) * v.module) return "Pinions overlap";
  }
  return "";
}
export function gearProblem(
  v: Vehicle,
  centres: number,
  facePinion = 40 / (v.modelScale || 10),
  faceSpur = 40 / (v.modelScale || 10),
) {
  if (Math.abs(v.motorZ) > centres + v.centreTrim)
    return "Shaft height exceeds gear spacing";
  if (Math.abs(v.centreTrim) > 0.001)
    return v.centreTrim > 0
      ? "Centres wider than nominal"
      : "Centres closer than nominal";
  if (Math.abs(v.pinionShift) >= (facePinion + faceSpur) / 2)
    return "Gear faces do not overlap";
  return motorConflict(v, centres);
}

export function outputSpeeds(v: Vehicle, carrierRPM: number, split: number) {
  const bias = v.differential === "open" ? split / 100 : 0;
  return { left: carrierRPM * (1 - bias), right: carrierRPM * (1 + bias) };
}
