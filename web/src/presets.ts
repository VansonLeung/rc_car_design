import { formulaPreset } from "./formula";
import { defaults, specs, mountLengths, type Vehicle } from "./vehicle";
import { corners, nominal } from "./suspension";
import type { Layout, Profile } from "./model";

// Catalog dimensions are editable envelopes. A zero capacity or C rating
// means unknown, so an unspecified rating never implies a current limit.
export const packs = [
  ["Original block", "Unspecified", "Block", 2, 7.4, 0, 0, 112, 46, 24],
  ["2 × 18650", "LiPo", "18650", 2, 7.4, 0, 0, 67, 38, 19],
  ["3 × 18650", "LiPo", "18650", 3, 11.1, 0, 0, 67, 57, 19],
  ["1 × 18650", "LiPo", "18650", 1, 3.7, 0, 0, 67, 19, 19],
  ["Mini 450 mAh", "LiPo", "Pouch", 1, 3.7, 450, 0, 38, 20, 7],
  ["5200 mAh · 60C", "LiPo", "Hardcase", 2, 7.4, 5200, 60, 136, 46, 25.5],
  ["Micro envelope", "LiPo", "Pouch", 1, 3.7, 0, 0, 22, 12, 5],
  ["Submicro envelope", "LiPo", "Pouch", 1, 3.7, 0, 0, 14, 7, 4],
  ["Compact 2S", "LiPo", "Pouch", 2, 7.4, 0, 0, 55, 27, 14],
].map(
  ([
    name,
    batteryType,
    packForm,
    series,
    volts,
    capacity,
    discharge,
    packL,
    packW,
    packH,
  ]) => ({
    name: String(name),
    values: {
      batteryType,
      packForm,
      series,
      volts,
      capacity,
      discharge,
      packL,
      packW,
      packH,
    } as Pick<
      Vehicle,
      | "batteryType"
      | "packForm"
      | "series"
      | "volts"
      | "capacity"
      | "discharge"
      | "packL"
      | "packW"
      | "packH"
    >,
  }),
);

// Max cross section, body length, shaft diameter, reference V and example
// no-load RPM. Family numbers do not specify a unique winding or gearbox.
const motorData: Record<Vehicle["motorCode"], number[]> = {
  Brushless: [36, 50, 3.2, 7.4, 22200],
  "130": [20, 25, 2, 3, 12300],
  "170": [20, 30, 2, 6, 14500],
  "370": [24.4, 30.8, 2.3, 7.4, 18000],
  "380": [27.7, 37.8, 2.3, 7.4, 16000],
  "540": [36, 50, 3.175, 7.4, 14500],
  N10: [12, 10, 1, 3.7, 13000],
  N20: [12, 15, 1, 3.7, 15000],
  N30: [12, 20, 1, 6, 17500],
  "010": [10, 12, 1, 3, 14000],
  "020": [12, 15, 1.5, 3, 16000],
  "030": [15, 20, 1.5, 3.7, 15500],
  "716": [7, 16, 0.8, 3.7, 45000],
  "720": [7, 20, 0.8, 3.7, 42000],
  "8520": [8.5, 20, 1, 3.7, 38000],
};
export const coreless = (code: string) => ["716", "720", "8520"].includes(code);
export function motorPreset(motorCode: Vehicle["motorCode"]) {
  const [motorD, motorL, shaftD, ratedV, ratedRPM] = motorData[motorCode];
  return {
    motorCode,
    motorD,
    motorL,
    shaftD,
    ratedV,
    ratedRPM,
    ...(motorCode === "Brushless" ? { kv: defaults.kv } : {}),
  };
}

export type Style = keyof typeof platforms;
// Reference dimensions in mm, scaled from a common 1:10 design.
// L, W, H, wheelbase to driven axle, track, tyre OD/width, deck, kg, grip.
export const platforms = {
  Drift: {
    name: "RC drift car",
    paint: "#e75829",
    dims: [373, 198, 114, 257, 166, 60, 20, 94, 1.5, 0.8],
  },
  "Formula 1": {
    name: "Formula 1",
    paint: "#df292d",
    dims: [497.6, 134, 95, 360, 166, 72, 32, 86, 1.35, 1.4],
  },
  Defender: {
    name: "Rover Defender 110",
    paint: "#768869",
    dims: [475.8, 200.8, 197, 302.2, 164, 82, 25, 110, 2.7, 1.05],
  },
  KMB: {
    name: "KMB double-decker",
    paint: "#ca2436",
    dims: [1200, 255, 440, 560, 208, 100, 30, 154, 7, 1],
  },
  Hiace: {
    name: "Toyota Hiace van",
    paint: "#e6ecef",
    dims: [469.5, 169.5, 198, 257, 141, 64, 18, 94, 1.8, 0.95],
  },
} as const;
export const styles = Object.keys(platforms) as Style[];
export const scales = (style: Style): Vehicle["modelScale"][] =>
  style === "Hiace" ? [10, 16, 18, 24, 32, 48, 64] : [10, 16, 18, 24];
const round = (x: number) => +x.toFixed(3);
export function platform(
  style: Style,
  modelScale: Vehicle["modelScale"],
  kiosk = false,
): Profile {
  const { paint, dims } = platforms[style];
  const [length, width, height, base, track, diameter, tyre, deck, mass, grip] =
    dims;
  const bus = style === "KMB",
    formula = style === "Formula 1",
    offroad = style === "Defender",
    drift = style === "Drift";
  const factor = 10 / modelScale,
    mm = (n: number) => round(n * factor);
  const layout = (second: boolean): Layout => {
    const offset = tyre / 2 + 7,
      pivot = track / 2 - offset,
      rack = drift ? 21 : 18,
      rackY = -17,
      arm = second ? 24 : 22;
    return {
      pivot: mm(pivot),
      rack: mm(rack),
      rackY: mm(rackY),
      arm: mm(arm),
      rod: mm(Math.hypot(pivot - rack, arm + rackY)),
      offset: mm(offset),
      diameter: mm(diameter),
      width: mm(tyre),
      low: -mm(20),
      high: mm(20),
      railWidth: mm(5),
      leftX: mm(-38),
      rightX: mm(33),
      railMin: mm(-50),
      railMax: mm(50),
    };
  };
  // Select physical packs and motors independently of the scale factor.
  const choices: Record<Vehicle["modelScale"], [string, number]> = {
    10: ["540", bus ? 5 : offroad ? 1 : 0],
    16: [bus || offroad ? "380" : "370", bus || offroad ? 1 : 8],
    18: [bus ? "380" : "370", bus || offroad ? 1 : 8],
    24: [bus ? "130" : "030", 4],
    32: ["N20", 6],
    48: ["716", 7],
    64: ["N10", 7],
  };
  const [motor, pack] = choices[modelScale];
  const battery = packs[pack].values;
  const longitudinal = modelScale >= 48;
  const v: Vehicle = {
    ...defaults,
    parts: [],
    bodyStyle: style,
    modelScale,
    paint,
    wheelbase: mm(base),
    track: mm(track),
    deck: mm(formula ? 98 : deck),
    bodyW: mm(width),
    roof: mm(height),
    thickness: Math.max(0.6, mm(3)),
    screw: mm(3.2),
    wall: Math.max(0.6, mm(1.6)),
    frontSlot: mm(4),
    rearSlot: mm(4),
    clearance: mm(offroad ? 19 : bus ? 14 : formula ? 5 : 7),
    arch: mm(diameter / 2 + (offroad ? 17 : formula ? 20 : 12)),
    sill: mm(offroad ? 24 : bus ? 18 : formula ? 8 : 12),
    overhang: mm(bus ? 240 : (length - base) / 2),
    ...(formula ? formulaPreset(kiosk ? "Kiosk" : "Compact", modelScale) : {}),
    rearExtra: bus ? mm(160) : 0,
    tagGap: bus ? mm(150) : 0,
    servoX: mm(-30),
    servoY: mm(-38),
    servoW: mm(40),
    servoD: mm(20),
    servoH: mm(25),
    link: mm(30),
    horn: mm(21),
    lock: drift ? 58 : bus ? 27 : 38,
    ...motorPreset(motor),
    // The bus needs the 1S winding of the 130, not the catalog 3 V example.
    ...(bus && modelScale === 24 ? { ratedV: 3.7 } : {}),
    ...battery,
    packX: mm(-12),
    packY: -mm(base * (longitudinal ? 0.42 : 0.52)),
    mount: longitudinal ? "bevel" : "right",
    gearClock: longitudinal ? 90 : offroad ? 26 : 15,
    gearPlane: mm(23),
    module: mm(
      longitudinal
        ? 0.6
        : bus
          ? modelScale === 18 || modelScale === 24
            ? 0.85
            : 0.8
          : offroad && modelScale === 16
            ? 0.78
            : modelScale === 18
              ? 0.78
              : 0.74,
    ),
    diffDiameter: mm(24),
    diffWidth: mm(26),
    differential: drift ? "spool" : "open",
    reduction: bus
      ? 7
      : offroad
        ? 6
        : formula
          ? 1.8
          : modelScale >= 32
            ? 5
            : 2.6,
    grip,
    mass: Math.max(0.02, +(mass * factor ** 2.6).toFixed(2)),
    thrust: Math.max(
      0.1,
      +(mass * factor ** 2.6 * (formula ? 10 : bus ? 2 : 5)).toFixed(2),
    ),
  };
  const method =
    kiosk || formula ? "velcro" : bus || offroad ? "clips" : "magnets";
  Object.assign(v, {
    frontMount: method,
    rearMount: method,
    ...Object.fromEntries(
      mountLengths.map((k) => [k, Math.max(specs[k].minimum, mm(defaults[k]))]),
    ),
  });
  if (kiosk) {
    if (![10, 16, 18].includes(modelScale) || !(drift || formula))
      throw new Error(
        "Kiosk templates require 1:10, 1:16 or 1:18 Drift or Formula 1",
      );
    Object.assign(v, {
      ...packs[modelScale === 18 ? 8 : 1].values,
      kiosk: true,
      deck: mm(modelScale === 10 ? 104 : 120),
      packX: modelScale === 10 ? -22 : modelScale === 16 ? -12 : -11,
      packY: -mm(base * (modelScale === 10 ? 0.55 : 0.5)),
      escY: -mm(base * 0.55),
      vtxY: -mm(base * 0.3),
      ...(modelScale !== 10
        ? {
            escW: mm(36),
            escL: mm(55),
            escH: mm(22),
            escX: mm(30),
            vtxX: mm(30),
            vtxW: mm(32),
            vtxL: mm(30),
            vtxH: mm(14),
            cameraSize: mm(16),
          }
        : {}),
      differential: "open",
      reduction: 6,
      thrust: +(v.mass * 2.8).toFixed(2),
      paint: drift ? "#13afab" : "#ff9b19",
    } satisfies Partial<Vehicle>);
  }
  const setting = {
    ...nominal,
    lower: mm(43),
    upper: mm(37),
    upright: mm(25),
    rise: mm(2),
    upperRise: mm(-4),
    tower: mm(52),
    bump: mm(offroad ? 15 : 10),
    droop: mm(8),
    camber: drift ? -2 : 0,
  };
  return {
    version: 1,
    units: "mm",
    angles: "deg",
    A: layout(false),
    B: layout(true),
    vehicle: v,
    workshop: {
      suspension: !kiosk && modelScale <= 32,
      placements: [],
      library: {},
      corners: Object.fromEntries(corners.map((c) => [c, { ...setting }])),
    },
  };
}
