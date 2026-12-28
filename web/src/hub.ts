import * as T from "three";
import { rad } from "./vehicle";
import type { Suspension } from "./suspension";
import { linkage } from "./suspension";

// The local Z axis passes through the two ball joints. Steering is a
// rotation about it. The common local X axis carries the entire spindle.
export function hubFrame(
  setup: Suspension,
  travel: number,
  sign: number,
  steer: number,
  baseX: number,
  baseY: number,
  height: number,
) {
  const pose = linkage(setup, travel);
  const root = new T.Group();
  root.position.set(baseX + sign * pose.dx, baseY, height + pose.dz);
  root.rotation.set(
    0,
    sign * pose.camber * rad,
    (steer + sign * setup.toe) * rad,
    "YZX",
  );
  root.updateMatrix();
  const point = (outward: number, up = 0) =>
    new T.Vector3(sign * outward, 0, up).applyMatrix4(root.matrix);
  // Use the same static midpoint reference as linkage(). A cambered
  // upright's midpoint is offset from its lower-joint datum.
  const datumX =
    baseX - (sign * setup.upright * Math.sin(setup.camber * rad)) / 2;
  const datumZ =
    height - (setup.upright * (Math.cos(setup.camber * rad) - 1)) / 2;
  const joint = ([x, z]: [number, number], y = 0) =>
    new T.Vector3(datumX + sign * x, baseY + y, datumZ + z);
  return { root, point, joint, pose };
}
