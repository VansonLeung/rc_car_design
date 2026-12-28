import { CatmullRomCurve3, Vector3 } from "three";
import { referenceLayout, referenceVehicle } from "./scaling";
import { deckPose, drive, hardwareScale, type LabProps } from "./vehicle";

export type WiringView = "all" | "drive" | "video" | "off";
type Point = [number, number, number];
type Wire = {
  circuit: "drive" | "video";
  from: string;
  to: string;
  signal: string;
  color: string;
  radius: number;
  curve: CatmullRomCurve3;
};

// Use the same centre lines for the harness schedule and the 3D view.
// Exploding the assembly moves the endpoints, never the exported lengths.
export function harness({ v, g, workshop }: LabProps, explode = 0): Wire[] {
  const wires: Wire[] = [];
  if (!v.kiosk) return wires;
  const scale = hardwareScale(v);
  if (scale !== 1) {
    return harness(
      {
        v: referenceVehicle(v),
        g: referenceLayout(g, scale),
        workshop,
      } as LabProps,
      explode / scale,
    ).map((w) => {
      w.curve.points.forEach((p) => p.multiplyScalar(scale));
      w.radius *= scale;
      return w;
    });
  }
  const pose = deckPose(v);
  const z = v.clearance + v.thickness + explode,
    ex = v.escX,
    front = v.escY + v.escL / 2,
    rear = v.escY - v.escL / 2,
    tx = v.vtxX,
    ty = v.vtxY - v.vtxL / 2,
    cy = (-v.wheelbase * v.cabin) / 100,
    packZ = z + v.packH,
    escZ = z + v.escH * 0.65,
    txZ = z + v.vtxH * 0.45;
  function add(
    circuit: Wire["circuit"],
    from: string,
    to: string,
    signal: string,
    color: string,
    radius: number,
    ...points: Point[]
  ) {
    // Motor terminals and the roof connector stay with their own assemblies.
    const fixed = from === "ESC output" || to === "Roof camera" ? 2 : 0;
    wires.push({
      circuit,
      from,
      to,
      signal,
      color,
      radius,
      curve: new CatmullRomCurve3(
        points.map(([x, y, z], i) => {
          if (i >= points.length - fixed) return new Vector3(x, y, z);
          const pt = pose.point(y, z);
          return new Vector3(x, pt.y, pt.z);
        }),
        false,
        "catmullrom",
        0.24,
      ),
    });
  }
  for (const sign of [-1, 1]) {
    const offset = sign * 2,
      positive = sign > 0;
    const pack: Point = [
      v.packX + sign * v.packW * 0.25,
      v.packY + v.packL * 0.4,
      packZ,
    ];
    add(
      "drive",
      v.series + "S pack",
      "ESC input",
      positive ? "VBAT +" : "GND",
      positive ? "#ff453f" : "#101822",
      1.25,
      pack,
      [pack[0], pack[1] + 8 - offset, packZ + 6],
      [ex - 8 + offset, front + 6 - offset, packZ + 6],
      [ex - 8 + offset, front, escZ],
    );
    const switched = v.cameraFeed === "esc";
    const start: Point = switched
      ? [ex + offset, front, escZ]
      : [pack[0] + 3, pack[1], packZ];
    add(
      "video",
      switched ? "ESC switched VBAT" : "Pack branch",
      "OpenIPC IN",
      positive ? "VBAT +" : "GND",
      positive ? "#ee5398" : "#434960",
      0.85,
      start,
      [start[0], start[1] + 9, switched ? escZ : packZ + 12],
      [tx + 7 + offset, ty - 7, txZ + 3],
      [tx + 7 + offset, ty, txZ],
    );
  }
  const sy = v.servoY - v.servoD / 2,
    sx = v.servoX + v.servoW / 4;
  ["GND", "BEC +", "PWM"].forEach((label, i) => {
    const d = (i - 1) * 2,
      x = Math.max(tx + v.vtxW / 2 + 4, ex + 9) + d;
    add(
      "drive",
      "ESC steering",
      "Servo",
      label,
      ["#753c25", "#ff684f", "#ffb434"][i],
      0.75,
      [ex + 9 + d, front, escZ],
      [x, front + 9, escZ],
      [x, v.vtxY, z + 9],
      [x, sy - 7 + d, z + 10],
      [sx + d, sy - 7 + d, z + v.servoH / 2],
      [sx + d, sy, z + v.servoH / 2],
    );
  });
  const power = drive(v, g, 0, workshop),
    axis = new Vector3(...power.axis);
  const normal = new Vector3(axis.y, -axis.x, 0).normalize();
  if (normal.lengthSq() === 0) normal.set(1, 0, 0);
  const brushless = v.motorCode === "Brushless";
  for (const [index, m] of power.motors.entries()) {
    const phases = brushless ? ["A", "B", "C"] : ["+", "−"];
    phases.forEach((p, i) => {
      const side = (i * 2) / (phases.length - 1) - 1;
      const end = new Vector3(...m.motorEnd)
        .addScaledVector(axis, 3 + explode)
        .addScaledVector(normal, side * v.motorD * 0.26);
      const approach = end.clone().addScaledVector(axis, 7);
      const bend = Math.min(rear, v.packY - v.packL / 2) - 10 + side * 3;
      const x = ex - side * 4 + index * 10;
      add(
        "drive",
        "ESC output",
        "Motor " + (index + 1),
        brushless ? "Phase " + p : "Motor " + p,
        (brushless
          ? ["#ffca29", "#3797ff", "#ff6359"]
          : ["#ffb134", "#3499fd"])[i],
        1.18,
        [x, rear, escZ],
        [x, bend, escZ + 3],
        [approach.x + side * 3, bend, escZ + 5],
        [approach.x + side * 3, approach.y, approach.z],
        end.toArray(),
      );
    });
  }
  const roof = v.roof + 2 * explode;
  add(
    "video",
    "OpenIPC sensor",
    "Roof camera",
    "Sensor cable",
    "#f0cd88",
    1.65,
    [tx, ty, txZ],
    [tx, ty - 7, txZ + 3],
    ...(tx
      ? ([
          [tx, ty - 7, z + v.packH + 8],
          [0, cy, z + v.packH + 8],
        ] as Point[])
      : ([[0, cy, z + v.vtxH + 5]] as Point[])),
    [0, cy, roof - 9],
    [0, cy, roof + 4],
  );
  return wires;
}

export function schedule(lab: LabProps) {
  return harness(lab).map(({ circuit, from, to, signal, color, curve }) => ({
    circuit,
    from,
    to,
    signal,
    color,
    routeMm: +curve.getLength().toFixed(1),
  }));
}
