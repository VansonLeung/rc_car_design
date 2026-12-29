import { envelopeAt } from "./adaptive";
import type { Vehicle } from "./vehicle";

// Old profiles use a common overhang at both ends. A non-zero Formula tail
// decouples the wing positions without moving either axle or the camera.
export const tail = (v: Vehicle) =>
  v.bodyStyle === "Formula 1" && v.formulaTail > 0
    ? v.formulaTail
    : v.overhang + (v.rearExtra || 0);
export const bodyLength = (v: Vehicle) => v.wheelbase + v.overhang + tail(v);

export function formulaPreset(
  formulaStyle: Vehicle["formulaStyle"],
  scale: number,
) {
  const mm = (x: number) => +((x * 10) / scale).toFixed(3);
  const gp = formulaStyle === "GP",
    kiosk = formulaStyle === "Kiosk";
  return {
    formulaStyle,
    overhang: mm(gp ? 90 : 75.2),
    formulaTail: mm(gp ? 74 : 62.4),
    cowlRise: mm(kiosk ? 12 : gp ? 5 : 8),
  };
}

function ease(t: number) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}

// All stations are in reference (1:10) mm, measured aft of the front axle.
// Preserve a high bridge above each carrier. The shoulders drop separately
// from the spine so the cowl can grow without raising the camera or nose.
export function formulaSection(v: Vehicle, y: number, inset = 0) {
  const L = v.wheelbase,
    x = -y,
    u = x / L,
    d = x - L;
  const gp = v.formulaStyle === "GP",
    reinforced = v.formulaStyle === "Kiosk";
  const w = v.bodyW / 2;
  const nose = ease((y - 10) / Math.max(1, v.overhang - 10));
  const noseDrop = ease((y - 16) / Math.max(1, v.overhang - 22));
  const pod = ease((x - 35) / 24);
  const shoulder = ease((x - 61) / (gp ? 69 : 49));
  const waist = ease((u - 0.53) / 0.33);
  const rear = ease((d + 32) / 32);
  const taper = ease((d - 13) / Math.max(1, tail(v) - 13));
  const cabin = Math.abs(u - v.cabin / 100);
  const cockpit = 1 - ease((cabin - 0.07) / 0.21);
  const engine = ease((u - 0.59) / 0.24);
  const hump = engine * (1 - taper);
  const cheek = v.kiosk ? 0.97 : 0.84;
  const snout =
    (gp ? 0.285 : reinforced ? 0.39 : 0.335) + 0.12 * ease((x + 4) / 42);
  const frontWidth = snout * (1 - nose) + (reinforced ? 0.22 : 0.16) * nose;
  const rearWidth =
    1 - (1 - cheek) * waist - (v.kiosk ? 0.16 : 0.13) * rear - 0.35 * taper;
  const styled =
    w *
    (frontWidth * (1 - pod) + pod * (rearWidth - (1 - cheek) * (1 - shoulder)));
  const { width, belt: required } = envelopeAt(v, y, styled);
  const frontBridge =
    y > 0 ? 1 - ease((y - 14) / 51) : 1 - ease((-y - 37) / 28);
  const rearBridge = ease((d + 45) / 20) * (1 - ease((d - 16) / 25));
  const bridge = Math.max(frontBridge, rearBridge);
  const opening =
    v.sill + Math.min(v.kiosk ? 48 : 72, (v.roof - v.sill) * 0.84) * bridge;
  const spine = 0.74 + 0.26 * cockpit;
  const crown = Math.max(
    spine,
    (v.kiosk ? 0.74 : 0.99) * (1 - ease((x - 29) / 90)),
    0.73 + 0.27 * engine,
  );
  const top = Math.max(
    required + 7,
    opening + 12,
    v.sill +
      (v.roof - v.sill) *
        (crown * (1 - noseDrop) + 0.18 * noseDrop - 0.52 * taper) +
      (v.cowlRise || 0) * hump,
  );
  const belt = Math.min(
    top - 6,
    Math.max(
      required,
      opening + 12,
      v.sill + (v.roof - v.sill) * (0.52 + 0.2 * engine - 0.4 * taper),
    ),
  );
  const side = width - inset;
  const neck = Math.min(
    side * 0.86,
    (gp ? 19 : 22) + 5 * cockpit + 12 * engine - inset,
  );
  const lip = Math.min(neck * 0.88, 11 + 10 * cockpit + 5 * engine - inset);
  return {
    top,
    opening,
    width,
    left: [
      [-side + Math.min(1, side * 0.09), opening],
      [-side + 0.4, opening + (belt - inset - opening) * 0.33],
      [-side, belt - inset],
      [-neck, belt + Math.min(4, (top - belt) * 0.3) - inset],
      [-lip, top - 1 - inset],
    ],
  };
}

// Interpolate the shoulder and crown above a lateral station.
export function coverHeight(
  section: ReturnType<typeof formulaSection>,
  x: number,
  inset = 0,
) {
  const roof = [...section.left.slice(2), [0, section.top - inset]];
  const px = Math.max(-Math.abs(x), roof[0][0]);
  for (let i = 1; i < roof.length; i++) {
    const [x0, z0] = roof[i - 1],
      [x1, z1] = roof[i];
    if (px <= x1 && x1 > x0) return z0 + ((z1 - z0) * (px - x0)) / (x1 - x0);
  }
  return section.top - inset;
}

export function validFormula(v: Vehicle, unit: number) {
  return (
    tail(v) > v.arch + 2 * v.wall &&
    v.bodyW > Math.max(48 * unit, 20 * v.wall) &&
    v.roof > v.sill + 10 * unit
  );
}
export const wingSpan = (v: Vehicle) =>
  v.formulaStyle === "GP" ? 194 : v.formulaStyle === "Kiosk" ? 180 : 190;
export const rearWingSpan = (v: Vehicle) =>
  v.formulaStyle === "GP" ? 135 : v.formulaStyle === "Kiosk" ? 122 : 130;
