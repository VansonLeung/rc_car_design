import schema from "../../docs/profile.schema.json";
import { nearest, type Layout, type Pose, type Id } from "./model";

export const specs = schema.$defs.Vehicle.properties;
export type Param = Exclude<keyof typeof specs, "parts" | "paint">;
export type Part = {
  name: string;
  stl: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  roll: number;
  pitch: number;
  scale: number;
};
export type Vehicle = Record<Param, number> & { paint: string; parts: Part[] };
export const defaults = Object.fromEntries(
  Object.entries(specs).map(([key, s]) => [
    key,
    "default" in s ? s.default : [],
  ]),
) as unknown as Vehicle;
export type LabProps = {
  g: Layout;
  rows: Pose[];
  v: Vehicle;
  change: (patch: Partial<Vehicle>) => void;
  id: Id;
  select: (id: Id) => void;
  command: number;
  setCommand: (n: number) => void;
  throttle: number;
  setThrottle: (n: number) => void;
};
export const clamp = (a: number, min: number, max: number) =>
  Math.min(max, Math.max(min, a));
export const rad = Math.PI / 180;

export function servo(v: Vehicle, g: Layout, command: number, rows: Pose[]) {
  const angle = ((command * v.lock) / 100 + v.trim) * rad;
  const x = v.servoX + v.horn * Math.sin(angle),
    y = v.servoY + v.horn * Math.cos(angle);
  const dy = g.rackY - y,
    span = v.link ** 2 - dy ** 2;
  const rack = x + Math.sqrt(Math.max(0, span));
  const rackPosition = clamp(rack, g.low, g.high);
  const pose = nearest(rows, rackPosition);
  const tipY = span < 0 ? y + Math.sign(dy) * v.link : g.rackY;
  const error =
    span <= 0
      ? "Drag link cannot reach the rack line"
      : !pose || rack < g.low || rack > g.high
        ? "Rack demand exceeds configured travel"
        : pose.error;
  return {
    x,
    y,
    angle,
    rack,
    rackPosition,
    tipY,
    pose,
    error,
    reachable: span > 0,
  };
}
export function drive(v: Vehicle, g: Layout, throttle: number) {
  const rpm = (v.kv * v.volts * throttle) / 100;
  const ratio = (v.spur / v.pinion) * v.reduction;
  const centres = ((v.spur + v.pinion) * v.module) / 2;
  const separation = Math.sqrt(Math.max(0, centres ** 2 - v.motorZ ** 2));
  const speed = ((rpm / ratio) * Math.PI * g.diameter) / 60000;
  return {
    rpm,
    ratio,
    centres,
    separation,
    speed,
    valid: Math.abs(v.motorZ) < centres,
  };
}
export function checkFit(v: Vehicle, g: Layout, rows: Pose[]) {
  const power = drive(v, g, 100);
  const tests: { label: string; pass: boolean; info: string }[] = [];
  const check = (label: string, pass: boolean, info: string) =>
    tests.push({ label, pass, info });
  const points = Array.from({ length: 101 }, (_, i) =>
    servo(v, g, 2 * i - 100, rows),
  );
  const blocked = points.filter((s) => s.error);
  check(
    "Servo travel",
    !blocked.length,
    blocked.length
      ? blocked.length + " blocked commands of 101"
      : "101 commands reachable",
  );
  const solved = points.filter((p) => !p.error);
  const contacts = solved.filter(
    (s) => s.pose?.wheels && s.pose.status !== "Clear",
  );
  const gaps = solved.flatMap((s) => (s.pose?.wheels ? [s.pose.gap] : []));
  check(
    "Front tyres / rails",
    !!gaps.length && !contacts.length,
    gaps.length
      ? Math.min(...gaps).toFixed(2) + " mm minimum gap"
      : "No solved positions",
  );
  const half = v.deck / 2;
  check(
    "Battery on deck",
    Math.abs(v.packX) + v.packW / 2 <= half &&
      v.packY - v.packL / 2 >= -v.wheelbase + 10 &&
      v.packY + v.packL / 2 <= -20,
    "Check the battery footprint",
  );
  const sx = v.servoX + v.servoW / 4;
  check(
    "Servo on deck",
    Math.abs(sx) + v.servoW / 2 <= half &&
      v.servoY + v.servoD / 2 <= -20 &&
      v.servoY - v.servoD / 2 >= -v.wheelbase + 10,
    "Check case footprint and mounting tabs",
  );
  const motorY = -v.wheelbase + power.separation;
  const xy = (x: number, y: number, w: number, h: number) =>
    Math.abs(v.packX - x) < (v.packW + w) / 2 &&
    Math.abs(v.packY - y) < (v.packL + h) / 2;
  check(
    "Battery / electronics",
    !xy(v.servoX + v.servoW / 4, v.servoY, v.servoW, v.servoD) &&
      !xy(half - 14, -v.wheelbase * 0.48, 24, 34),
    "Top view of servo and ESC",
  );
  check(
    "Battery / motor",
    !xy(20 - v.motorL / 2, motorY, v.motorL, v.motorD),
    "Top view of motor can",
  );
  check(
    "Gear centres",
    power.valid && v.spur > v.pinion,
    power.centres.toFixed(2) + " mm shaft spacing",
  );
  const clearance = (g.diameter - (v.spur + 2) * v.module) / 2;
  check(
    "Spur / ground",
    clearance > 0,
    clearance.toFixed(2) + " mm below gear",
  );
  const motorClearance =
    g.diameter / 2 + v.motorZ - v.motorD / 2 - v.clearance - v.thickness;
  check(
    "Motor / deck",
    motorClearance >= 0,
    motorClearance.toFixed(2) + " mm above deck",
  );
  const tyres = Math.max(g.pivot * 2 + 2 * g.offset, v.track) + g.width;
  check(
    "Body width",
    tyres < v.bodyW - 2 * v.wall,
    (v.bodyW - 2 * v.wall - tyres).toFixed(1) +
      " mm total spare at zero heading",
  );
  const reach = Math.max(
    g.diameter / 2,
    ...solved.flatMap(
      (s) =>
        s.pose?.wheels?.flatMap((w) => w.outline.map((p) => Math.abs(p[1]))) ||
        [],
    ),
  );
  check(
    "Wheel openings",
    !!solved.length &&
      v.arch > reach &&
      v.arch < v.overhang &&
      v.arch < v.wheelbase / 2,
    (v.arch - reach).toFixed(1) + " mm arch radius margin in plan",
  );
  return tests;
}
export function download(name: string, data: BlobPart, type: string) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
