import schema from "../../docs/profile.schema.json";
import { rad, clamp } from "./vehicle";
import type { Point } from "./model";
import type { Workshop } from "./parts";
export const suspensionSpecs = schema.$defs.Suspension.properties;
export type Setting = keyof typeof suspensionSpecs;
export type Suspension = Record<Setting, number>;
export const corners = ["FL", "FR", "RL", "RR"] as const;
export type Corner = (typeof corners)[number];
export type Travel = Record<Corner, number>;
export const level: Travel = { FL: 0, FR: 0, RL: 0, RR: 0 };
export const nominal = Object.fromEntries(
  Object.entries(suspensionSpecs).map(([k, r]) => [k, r.default]),
) as Suspension;
export const fixedHub = { ...nominal, camber: 0, toe: 0 };
export function config(w: Workshop, c: Corner) {
  return w.corners[c] ?? nominal;
}
export function opposite(c: Corner): Corner {
  return ({ FL: "FR", FR: "FL", RL: "RR", RR: "RL" } as const)[c];
}

// Front-view four-bar linkage. Coordinates measure outboard distance and
// height relative to the static hub. Travel is imposed at the lower ball.
export function linkage(s: Suspension, travel: number) {
  const { lower, upper, upright: u, rise, upperRise, camber } = s;
  const l: Point = [-Math.sqrt(lower ** 2 - rise ** 2), -u / 2 - rise];
  const top: Point = [
    u * Math.sin(camber * rad) - Math.sqrt(upper ** 2 - upperRise ** 2),
    u * (Math.cos(camber * rad) - 0.5) - upperRise,
  ];
  const dz = rise + travel;
  const bottom: Point = [
    l[0] + Math.sqrt(Math.max(0, lower ** 2 - dz ** 2)),
    travel - u / 2,
  ];
  const x = top[0] - bottom[0],
    z = top[1] - bottom[1],
    d = Math.hypot(x, z);
  const invalid =
    Math.abs(dz) >= lower || d <= Math.abs(u - upper) || d >= u + upper;
  const angle =
    Math.atan2(x, z) +
    Math.acos(
      clamp(
        (u * u + d * d - upper * upper) / (2 * u * Math.max(0.000001, d)),
        -1,
        1,
      ),
    );
  const high: Point = [
    bottom[0] + u * Math.sin(angle),
    bottom[1] + u * Math.cos(angle),
  ];
  const pickup: Point = [
    l[0] + ((bottom[0] - l[0]) * s.shock) / 100,
    l[1] + (dz * s.shock) / 100,
  ];
  const mount: Point = [l[0] + 3, l[1] + s.tower];
  const length = Math.hypot(mount[0] - pickup[0], mount[1] - pickup[1]);
  return {
    l,
    top,
    bottom,
    high,
    pickup,
    mount,
    length,
    invalid,
    camber: angle / rad,
    dx: (bottom[0] + high[0] - u * Math.sin(camber * rad)) / 2,
    dz: (bottom[1] + high[1] - u * (Math.cos(camber * rad) - 1)) / 2,
  };
}
export function evaluate(s: Suspension, t: number) {
  const pose = linkage(s, t);
  const ratio =
    (linkage(s, t - 0.01).length - linkage(s, t + 0.01).length) / 0.02;
  const compression = linkage(s, 0).length - pose.length;
  return {
    ...pose,
    ratio,
    compression,
    wheelRate: s.spring * ratio ** 2,
    force: s.spring * compression,
  };
}
