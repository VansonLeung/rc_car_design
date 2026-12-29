import { withEquipment } from "./adaptive";
import { coverHeight, formulaSection, tail } from "./formula";
import { referenceVehicle, referenceLayout } from "./scaling";
import { deckPose, drive, hardwareScale, type LabProps } from "./vehicle";

// Sample the inside of the cowl above each package. The underside and axle
// exits are intentionally open. Clearance here measures top and side cover.
export function formulaFit(lab: LabProps) {
  const { v, g, workshop } = lab;
  const unit = hardwareScale(v),
    ref = withEquipment(referenceVehicle(v), referenceLayout(g, unit));
  const power = drive(v, g, 0, workshop);
  const pose = deckPose(v);
  let gap = Infinity,
    part = "";
  function sample(label: string, x: number, y: number, z: number) {
    const station = y / unit;
    const section = formulaSection(ref, station, ref.wall);
    const across = Math.abs(x) / unit;
    let room = Math.min(
      station + ref.wheelbase + tail(ref) - ref.wall,
      ref.overhang - ref.wall - station,
      -section.left[2][0] - across,
    );
    if (room >= 0)
      room = Math.min(room, coverHeight(section, across, ref.wall) - z / unit);
    if (room * unit < gap) {
      gap = room * unit;
      part = label;
    }
  }
  function pack(
    label: string,
    x: number,
    y: number,
    w: number,
    l: number,
    h: number,
  ) {
    for (let i = 0; i <= 8; i++) {
      const p = pose.point(
        y + l * (i / 8 - 0.5),
        v.clearance + v.thickness + h,
      );
      for (const sign of [-1, 1]) sample(label, x + (sign * w) / 2, p.y, p.z);
    }
  }
  pack("Battery", v.packX, v.packY, v.packW, v.packL, v.packH);
  if (v.kiosk) {
    pack("ESC", v.escX, v.escY, v.escW, v.escL, v.escH);
    pack("OpenIPC", v.vtxX, v.vtxY, v.vtxW, v.vtxL, v.vtxH);
  }
  // The drive shaft runs across X or in the YZ plane for a bevel drive.
  function ring(
    label: string,
    [x, y, z]: number[],
    radius: number,
    length: number,
    bevel = power.bevel,
  ) {
    const [ax, ay, az] = bevel ? power.axis : [1, 0, 0];
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16,
        r = radius * Math.cos(a),
        s = radius * Math.sin(a);
      for (const t of [-length / 2, 0, length / 2]) {
        sample(
          label,
          x + t * ax + (bevel ? r : 0),
          y + t * ay + (bevel ? -s * az : r),
          z + t * az + (bevel ? s * ay : s),
        );
      }
    }
  }
  for (const m of power.motors) {
    ring("Motor", m.motor, v.motorD / 2, v.motorL);
    ring(
      "Pinion",
      m.pinion,
      ((v.pinion + 2) * v.module) / 2,
      workshop.library.pinion?.values.face ?? 4 * unit,
    );
  }
  ring(
    "Spur",
    power.spur,
    ((v.spur + 2) * v.module) / 2,
    workshop.library.spur?.values.face ?? 4 * unit,
  );
  ring(
    "Differential",
    power.output,
    power.caseDiameter / 2,
    power.caseWidth,
    false,
  );
  return {
    label: "Formula cover",
    pass: gap > 0,
    info:
      part +
      " · " +
      Math.abs(gap).toFixed(2) +
      (gap > 0 ? " mm sampled margin" : " mm outside cover"),
  };
}
