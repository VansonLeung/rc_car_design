import { scaleChassis } from "./outline";
import type { LabProps, Vehicle } from "./vehicle";
import type { Component } from "./parts";
import type { Layout, Pose, Point, Wheel } from "./model";
import { templates } from "./parts";
import { servo, hardwareScale, mountLengths } from "./vehicle";

// Hardware details (fillets, bolt heads, hubs) are authored in 1:10 units.
// Convert lengths only; the editor, clearances and STL output stay in mm.

const lengths = [
  ...mountLengths,
  "escW",
  "escH",
  "escL",
  "escX",
  "escY",
  "vtxW",
  "vtxH",
  "vtxL",
  "vtxX",
  "vtxY",
  "cameraSize",
  "horn",
  "link",
  "servoX",
  "servoY",
  "servoW",
  "servoD",
  "servoH",
  "shaftD",
  "module",
  "motorD",
  "motorL",
  "motorZ",
  "gearPlane",
  "centreTrim",
  "pinionShift",
  "driveX",
  "diffWidth",
  "diffDiameter",
  "wheelbase",
  "track",
  "deck",
  "thickness",
  "clearance",
  "rearClearance",
  "frontSlot",
  "rearSlot",
  "screw",
  "packL",
  "packW",
  "packH",
  "packX",
  "packY",
  "bodyW",
  "roof",
  "overhang",
  "formulaTail",
  "cowlRise",
  "rearExtra",
  "tagGap",
  "arch",
  "sill",
  "wall",
] as const;
function resize<T extends object>(
  a: T,
  keys: readonly string[],
  scale: number,
): T {
  const copy = { ...a } as Record<string, unknown>;
  for (const k of keys) if (typeof copy[k] === "number") copy[k] *= scale;
  return copy as T;
}
export function referencePart(p: Component, factor: number) {
  const t = templates[p.template];
  const keys = [...t.geometry, ...t.interfaces]
    .filter((d) => d.unit === "mm")
    .map((d) => d.key);
  const values = resize(
    p.values,
    [
      ...keys,
      "rearExtra",
      "tagGap",
      ...(p.template === "shell"
        ? [...mountLengths, "formulaTail", "cowlRise"]
        : []),
    ],
    factor,
  );
  delete values.unitScale;
  if (p.template === "shell" && p.chassis) {
    values.deck *= factor;
    values.clearance *= factor;
    values.thickness *= factor;
  }
  return {
    ...p,
    values,
    chassis: scaleChassis(p.chassis, factor),
    packages: p.packages?.map((row) => row.map((v) => v * factor)),
  };
}
export function referenceLayout(g: Layout, unit: number) {
  return resize(g, Object.keys(g), 1 / unit);
}
export function referencePose(p: Pose, unit: number): Pose {
  const factor = 1 / unit;
  const point = ([x, y]: Point): Point => [x * factor, y * factor];
  const wheel = (a: Wheel) => ({
    ...a,
    centre: point(a.centre),
    hole: point(a.hole),
    outline: a.outline.map(point),
    rodEnd: a.rodEnd && point(a.rodEnd),
  });
  return {
    ...p,
    d: p.d * factor,
    wheels: p.wheels?.map(wheel),
    preview: p.preview?.map(wheel),
    line: p.line?.map(point),
  };
}
export function referenceVehicle(v: Vehicle) {
  const car = resize(v, lengths, 1 / hardwareScale(v));
  car.chassis = scaleChassis(v.chassis, 1 / hardwareScale(v));
  car.modelScale = 10;
  return car;
}
export function referenceLab(lab: LabProps): LabProps {
  const { v, g, workshop: w } = lab,
    factor = 1 / hardwareScale(v);
  const car = referenceVehicle(v);
  car.parts = v.parts.map((p) => resize(p, ["x", "y", "z", "scale"], factor));
  const { pose: p } = servo(v, g, lab.command, lab.rows);
  const layout = resize(g, Object.keys(g), factor);
  const { rackPosition } = servo(car, layout, lab.command, []);
  return {
    ...lab,
    v: car,
    g: layout,
    rows: p ? [{ ...referencePose(p, 1 / factor), d: rackPosition }] : [],
    travel: resize(lab.travel, Object.keys(lab.travel), factor),
    workshop: {
      ...w,
      corners: Object.fromEntries(
        Object.entries(w.corners).map(([key, s]) => [
          key,
          resize(
            s,
            [
              "lower",
              "upper",
              "rise",
              "upperRise",
              "upright",
              "tower",
              "bump",
              "droop",
            ],
            factor,
          ),
        ]),
      ),
      library: Object.fromEntries(
        Object.entries(w.library).map(([key, item]) => [
          key,
          templates[key] ? referencePart(item, factor) : item,
        ]),
      ),
      placements: w.placements.map((p) => resize(p, ["x", "y", "z"], factor)),
    },
  };
}
