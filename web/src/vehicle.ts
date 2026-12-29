import { contains, contour, rect } from "./outline";
import { transmission, gearProblem } from "./transmission";
import schema from "../../docs/profile.schema.json";
import { nearest, type Layout, type Pose, type Id } from "./model";

export const specs = schema.$defs.Vehicle.properties;
export type Param = Exclude<
  keyof typeof specs,
  | "rearClearance"
  | "chassis"
  | "parts"
  | "frontMount"
  | "rearMount"
  | "magnetShape"
  | "magnetTarget"
  | "kiosk"
  | "cameraFeed"
  | "paint"
  | "mount"
  | "differential"
  | "bodyStyle"
  | "formulaStyle"
  | "formulaAccent"
  | "modelScale"
  | "motorCode"
  | "batteryType"
  | "packForm"
>;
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
export const mountMethods = specs.frontMount.enum as (
  "none" | "clips" | "magnets" | "velcro"
)[];
export const mountLengths = [
  "frontSpan",
  "rearSpan",
  "frontDrop",
  "rearDrop",
  "beamSize",
  "postD",
  "clipBore",
  "clipPitch",
  "mountPlay",
  "magnetD",
  "magnetH",
  "capH",
  "padW",
  "padL",
  "padH",
  "padSeat",
] as const;
export const mountKeys = [
  ...mountLengths,
  "frontStation",
  "rearStation",
  "padTilt",
] as const;
export const mountExtras = [
  ...mountKeys,
  "frontKind",
  "rearKind",
  "squareMagnet",
  "doubleMagnet",
];
export type MountMethod = (typeof mountMethods)[number];
export type Vehicle = Record<Param, number> & {
  chassis: import("./outline").Chassis | null;
  packages?: number[][] | null;
  rearClearance: number | null;
  formulaStyle: (typeof specs.formulaStyle.enum)[number];
  formulaAccent: string;
  bodyStyle: import("./presets").Style;
  modelScale: 10 | 16 | 18 | 24 | 32 | 48 | 64;
  motorCode: (typeof specs.motorCode.enum)[number];
  batteryType: (typeof specs.batteryType.enum)[number];
  packForm: (typeof specs.packForm.enum)[number];
  frontMount: MountMethod;
  rearMount: MountMethod;
  magnetShape: "round" | "square";
  magnetTarget: "steel" | "magnet";
  kiosk: boolean;
  cameraFeed: "esc" | "battery";
  paint: string;
  parts: Part[];
  mount: "right" | "left" | "bevel";
  differential: "open" | "spool";
};
export const defaults = Object.fromEntries(
  Object.entries(specs).map(([key, s]) => [
    key,
    "default" in s ? s.default : [],
  ]),
) as unknown as Vehicle;
export const hardwareScale = (v: Vehicle) => 10 / (v.modelScale || 10);
export type LabProps = {
  newPlatform: () => void;
  workshop: import("./parts").Workshop;
  setWorkshop: (w: import("./parts").Workshop) => void;
  updateLayout: (key: import("./model").Key, value: number) => void;
  part: string;
  pick: (key: string) => void;
  navigate: (tab: number) => void;
  travel: import("./suspension").Travel;
  moveSuspension: (t: import("./suspension").Travel) => void;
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
// Ground coordinates use +Y forward. A positive rake raises the rear.
// at() measures a plane by its perpendicular offset from the deck underside.
export function deckPose(v: Vehicle) {
  const front = v.clearance,
    rear = v.rearClearance ?? front;
  const slope = (front - rear) / v.wheelbase;
  const angle = Math.atan(slope);
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const at = (y: number, offset = v.thickness) =>
    front + y * slope + offset / cos;
  const point = (y: number, z: number) => ({
    y: y * cos - (z - front) * sin,
    z: front + y * sin + (z - front) * cos,
  });
  return { front, rear, slope, angle, sin, cos, at, point, rake: -angle / rad };
}

export function deckCentre(v: Vehicle) {
  const pose = deckPose(v);
  return {
    x: 0,
    y: -v.wheelbase / 2,
    z: pose.at(-v.wheelbase / 2),
    roll: -pose.rake,
    pitch: 0,
    yaw: 0,
  };
}

export function drive(
  v: Vehicle,
  g: Layout,
  throttle: number,
  workshop?: LabProps["workshop"],
) {
  const rpmPerVolt = v.motorCode === "Brushless" ? v.kv : v.ratedRPM / v.ratedV;
  const rpm = (rpmPerVolt * v.volts * throttle) / 100;
  const ratio = (v.spur / v.pinion) * v.reduction;
  const facePinion = workshop?.library.pinion?.values.face,
    faceSpur = workshop?.library.spur?.values.face;
  const layout = transmission(v, g, facePinion, faceSpur);
  const issue = gearProblem(v, layout.centres, facePinion, faceSpur);
  // Project the motor cylinder onto the deck normal, including tilted shafts.
  const pose = deckPose(v);
  const axial = Math.abs(layout.axis[2] * pose.cos - layout.axis[1] * pose.sin);
  const extent =
    (v.motorL * axial + v.motorD * Math.sqrt(Math.max(0, 1 - axial ** 2))) / 2;
  const speed = ((rpm / ratio) * Math.PI * g.diameter) / 60000;
  return {
    rpm,
    ratio,
    ...layout,
    motorDeckGap:
      Math.min(
        ...layout.motors.map(
          ({ motor: [, y, z] }) => (z - pose.at(y)) * pose.cos,
        ),
      ) - extent,
    issue,
    speed,
    valid: !issue,
  };
}
export function checkFit(
  v: Vehicle,
  g: Layout,
  rows: Pose[],
  workshop?: LabProps["workshop"],
) {
  const power = drive(v, g, 100, workshop);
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
  const scale = hardwareScale(v);
  if (workshop?.library.pinion?.values.bore != null) {
    const gap = workshop.library.pinion.values.bore - v.shaftD;
    check(
      "Motor shaft / pinion",
      Math.abs(gap) < 0.05,
      gap.toFixed(3) + " mm nominal bore difference",
    );
  }
  if (v.motorCode !== "Brushless")
    check(
      "Brushed motor voltage",
      v.volts <= v.ratedV,
      v.volts +
        " V pack · " +
        v.ratedV +
        " V reference. Verify winding and ESC limits.",
    );
  if (v.packForm === "18650")
    check(
      "18650 envelope",
      v.packW >= 18 * v.series && v.packL >= 65 && v.packH >= 18,
      "Check cell spacing, casing and leads",
    );
  const half = v.deck / 2;
  const onDeck = (x: number, y: number, w: number, l: number) =>
    v.chassis
      ? contains(contour(v), rect(x, y, w, l))
      : Math.abs(x) + w / 2 <= half &&
        y - l / 2 >= -v.wheelbase + 10 * scale &&
        y + l / 2 <= -20 * scale;
  check(
    "Battery on deck",
    onDeck(v.packX, v.packY, v.packW, v.packL),
    "Check the battery footprint",
  );
  const sx = v.servoX + v.servoW / 4;
  check(
    "Servo on deck",
    onDeck(sx, v.servoY, v.servoW, v.servoD),
    "Check case footprint and mounting tabs",
  );
  const { motors, envelope } = power;
  const xy = (x: number, y: number, w: number, h: number) =>
    Math.abs(v.packX - x) < (v.packW + w) / 2 &&
    Math.abs(v.packY - y) < (v.packL + h) / 2;
  check(
    "Battery / electronics",
    !xy(v.servoX + v.servoW / 4, v.servoY, v.servoW, v.servoD) &&
      (v.kiosk
        ? !xy(v.escX, v.escY, v.escW, v.escL) &&
          !xy(v.vtxX, v.vtxY, v.vtxW, v.vtxL)
        : !xy(half - 14 * scale, -v.wheelbase * 0.48, 24 * scale, 34 * scale)),
    v.kiosk
      ? "Servo, ESC and transmitter footprints"
      : "Top view of servo and ESC",
  );
  if (v.kiosk) {
    check(
      "Kiosk battery",
      v.series === 2 &&
        v.volts === 7.4 &&
        v.packForm === (v.modelScale === 18 ? "Pouch" : "18650") &&
        v.batteryType === "LiPo",
      v.modelScale === 18
        ? "Compact 2S 7.4 V pouch"
        : "2S 7.4 V · 18650 LiPo preset",
    );
    check(
      "OpenIPC supply",
      v.volts >= 6 && v.volts <= 12,
      v.volts + " V nominal · 6–12 V input · verify loaded voltage",
    );
    const boards = [
      { name: "ESC", x: v.escX, y: v.escY, w: v.escW, l: v.escL },
      { name: "OpenIPC", x: v.vtxX, y: v.vtxY, w: v.vtxW, l: v.vtxL },
    ];
    for (const b of boards) {
      const clear = (x: number, y: number, w: number, l: number) =>
        Math.abs(x - b.x) >= (b.w + w) / 2 ||
        Math.abs(y - b.y) >= (b.l + l) / 2;
      check(
        b.name + " placement",
        onDeck(b.x, b.y, b.w, b.l) &&
          clear(sx, v.servoY, v.servoW + 8 * scale, v.servoD) &&
          boards.every((o) => b === o || clear(o.x, o.y, o.w, o.l)) &&
          motors.every(({ motor }) =>
            clear(motor[0], motor[1], 2 * envelope[0], 2 * envelope[1]),
          ),
        "Deck, steering, motor and board footprints",
      );
    }
  }
  check(
    "Battery / motor",
    motors.every(
      ({ motor }) => !xy(motor[0], motor[1], envelope[0] * 2, envelope[1] * 2),
    ),
    "Top view of motor can",
  );
  if (!power.bevel) {
    const clearance = power.spacing - (v.motorD + power.caseDiameter) / 2;
    const overlap = motors.some(
      (m) => Math.abs(m.motor[0] - v.driveX) < (v.motorL + power.caseWidth) / 2,
    );
    check(
      "Motor / output case",
      !overlap || clearance >= 0,
      overlap
        ? clearance.toFixed(2) + " mm radial clearance"
        : "Separate axial positions",
    );
  }
  check(
    "Motor / rear wheels",
    motors.every(
      (m) =>
        Math.abs(m.motor[0]) + envelope[0] <= (v.track - g.width) / 2 ||
        Math.abs(m.motor[1] + v.wheelbase) > envelope[1] + g.diameter / 2,
    ),
    "Top view of can and rear tyres",
  );
  check(
    "Gear centres",
    power.valid && v.spur > v.pinion,
    power.issue || power.spacing.toFixed(2) + " mm shaft spacing",
  );
  const bottom = Math.min(power.spurBottom, power.pinionBottom);
  check(
    "Gears / ground",
    bottom > 0,
    bottom.toFixed(2) + " mm under lowest gear",
  );
  check(
    "Motor / deck plane",
    power.motorDeckGap >= 0,
    power.motorDeckGap.toFixed(2) + " mm above deck height",
  );
  const caseGap =
    v.gearPlane -
    (power.bevel ? power.caseDiameter : power.caseWidth) / 2 -
    (workshop?.library.spur?.values.face ?? 4 * scale) / 2;
  check(
    "Spur / output case",
    caseGap >= 0,
    caseGap.toFixed(1) + " mm axial gap",
  );
  check(
    "Output / ground",
    g.diameter > power.caseDiameter,
    ((g.diameter - power.caseDiameter) / 2).toFixed(1) +
      " mm under rear output",
  );
  const tyres = Math.max(g.pivot * 2 + 2 * g.offset, v.track) + g.width;
  check(
    v.bodyStyle === "Formula 1" ? "Sidepods / wheels" : "Body width",
    v.bodyStyle === "Formula 1"
      ? v.deck < v.track - g.width
      : tyres < v.bodyW - 2 * v.wall,
    v.bodyStyle === "Formula 1"
      ? "Open wheels · check lock against nose"
      : (v.bodyW - 2 * v.wall - tyres).toFixed(1) +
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
