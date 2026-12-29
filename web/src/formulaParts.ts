import { withEquipment } from "./adaptive";
import * as T from "three";
import {
  coverHeight,
  formulaSection,
  tail,
  wingSpan,
  rearWingSpan,
} from "./formula";
import { cad } from "./mountCad";
import { shell } from "./mounts";
import { referenceLayout, referenceVehicle } from "./scaling";
import { hardwareScale, type LabProps, type Vehicle } from "./vehicle";

export const panels = [
  "Centre body",
  "Nose cone",
  "Left sidepod",
  "Right sidepod",
] as const;
export const details = [
  "Front wing",
  "Rear wing",
  "Halo",
  "Airbox",
  "Diffuser",
  "Left floor",
  "Right floor",
] as const;
export type Detail = (typeof details)[number] | "Cockpit tub" | "Camera cradle";
export type FormulaPart = (typeof panels)[number] | Detail;
export const options = (v: Vehicle): FormulaPart[] => [
  ...panels,
  ...details,
  v.kiosk ? "Camera cradle" : "Cockpit tub",
];

// Coordinates match the shell's reference frame. The installed preview and
// downloadable solids share these shapes, including the wing supports.
export function detail(v: Vehicle, name: Detail) {
  const heavy = v.formulaStyle === "Kiosk";
  const t = heavy ? 4 : 3,
    L = v.wheelbase,
    back = -L - tail(v),
    front = v.overhang;
  const y = (-L * v.cabin) / 100,
    z = v.roof;
  return cad(
    ({
      hull,
      shoe,
      box,
      shift,
      rotate,
      scale,
      union,
      cut,
      geometry,
      cylinder,
    }) => {
      const sides = [-1, 1];
      const post = (
        width: number,
        length: number,
        x: number,
        y: number,
        cap: number,
      ) =>
        shift(
          rotate(
            shoe(
              width,
              length,
              (dx, dy) =>
                Math.max(
                  1,
                  cap - coverHeight(formulaSection(v, y - dy), x + dx),
                ),
              0,
            ),
            180,
          ),
          x,
          y,
          cap,
        );

      switch (name) {
        case "Front wing": {
          const span = wingSpan(v);
          const plane = (depth: number, dy: number, h: number, angle: number) =>
            shift(
              rotate(box(span, depth, t), angle),
              0,
              front - dy,
              v.sill + h,
            );
          return geometry(
            union(
              plane(13, 7, -t, 0),
              cut(
                plane(8, 15, 1, -16),
                box(43, 30, 25, 0, front - 12, v.sill - 3),
              ),
              ...sides.map((s) =>
                box(
                  t,
                  20,
                  heavy ? 16 : 14,
                  s * (span / 2 - 1),
                  front - 10,
                  v.sill - t,
                ),
              ),
            ),
          );
        }
        case "Rear wing": {
          const span = rearWingSpan(v);
          const high = z + v.cowlRise + 12;

          return geometry(
            union(
              shift(rotate(box(span, 19, t), -9), 0, back + 20, high - 12),
              shift(rotate(box(span, 11, t), -20), 0, back + 7, high - 3),
              ...sides.flatMap((s) => [
                box(t, 31, 31, s * (span / 2 - 1), back + 15.5, high - 25),
                post(t, 9, s * 10, back + 16, high - 10),
              ]),
            ),
          );
        }
        case "Halo": {
          // The kiosk guard leaves a clear channel in front of the lens.
          const h = v.kiosk ? Math.max(19, v.cameraSize + 7) : 17;
          const rim = cut(
            scale(cylinder(46, t), 1, 1.43, 1),
            scale(cylinder(46 - 2 * t, t + 2, 0, 0, -1), 1, 1.43, 1),
          );
          const hoop = v.kiosk ? cut(rim, box(80, 40, 20, 0, 33, -5)) : rim;
          return geometry(
            union(
              shift(hoop, 0, y, z + h),
              ...sides.map((s) => post(t + 1, 7, s * 18, y - 16, z + h + 1)),
              ...(v.kiosk
                ? sides.map((s) => post(t, 6, s * 20, y + 9, z + h + 1))
                : [post(4, 6, 0, y + 30, z + h + 1)]),
            ),
          );
        }
        case "Camera cradle": {
          const w = v.cameraSize;
          return geometry(
            shift(
              cut(
                box(w + 6, w, 7),
                box(w, w + 2, 8, 0, 0, 4),
                box(10, 8, 8, 0, 0, -1),
              ),
              0,
              y,
              z,
            ),
          );
        }
        case "Cockpit tub":
          return geometry(
            shift(
              cut(box(31, 51, 18), box(26, 46, 20, 0, 0, 3)),
              0,
              y,
              z - 18 - v.wall - 1,
            ),
          );
        case "Airbox": {
          const cy = y - 49;
          const centre = formulaSection(v, cy).top + 17;
          const foot = shift(
            shoe(
              40,
              86,
              (dx, dy) => coverHeight(formulaSection(v, cy - 24 + dy), dx),
              0,
            ),
            0,
            cy - 24,
            0,
          );
          const inlet = (diameter: number, length: number) =>
            shift(
              rotate(scale(cylinder(diameter, length), 1, 0.8, 1), -90),
              0,
              cy - 8,
              centre,
            );
          const ramp = hull(
            inlet(30, 18),
            box(26, 63, 3, 0, cy - 22, 0),
            box(5, 6, 3, 0, cy - 54, centre - 8),
          );
          return geometry(cut(ramp, foot, inlet(20, 21)));
        }
        case "Diffuser":
          return geometry(
            union(
              box(87, 19, 3, 0, back + 9.5, v.sill - 3),
              ...[-2, -1, 0, 1, 2].map((i) =>
                box(3, 18, 5, i * 20, back + 9, v.sill - 6),
              ),
            ),
          );
        case "Left floor":
        case "Right floor": {
          const side = name === "Left floor" ? -1 : 1;
          return geometry(
            box(
              16,
              Math.max(15, L - 150),
              3,
              side * (v.deck / 2 + 8),
              -L / 2,
              v.sill - 3,
            ),
          );
        }
      }
    },
  );
}

function isPanel(name: FormulaPart): name is (typeof panels)[number] {
  return panels.some((p) => p === name);
}
export function printableFormula(lab: LabProps, name: FormulaPart) {
  const factor = hardwareScale(lab.v);
  const v = withEquipment(
    referenceVehicle(lab.v),
    referenceLayout(lab.g, factor),
  );
  const build = () => {
    if (!isPanel(name)) return detail(v, name);
    const skin = shell(referenceLayout(lab.g, factor), v);
    try {
      return cad(({ fromSkin, box, cut, intersect, geometry }) => {
        const solid = fromSkin(skin);
        // These are matching butt seams, inboard of the sidepod shoulders.
        const mid = v.bodyW * 0.26,
          L = v.wheelbase;
        const pod = (s: number) =>
          box(400, L * 0.55, 1000, s * (mid + 200), -L * 0.49, -1);
        const masks = [box(800, 500, 1000, 0, 273, -1), pod(-1), pod(1)];
        return geometry(
          name === "Centre body"
            ? cut(solid, ...masks)
            : intersect(solid, masks[panels.indexOf(name) - 1]),
        );
      });
    } finally {
      skin.dispose();
    }
  };
  const geo = build();
  geo.scale(factor, factor, factor);

  return geo;
}

// Thin painted ribbons follow the loft. They stay out of the STL.
function livery(v: Vehicle) {
  const positions: number[] = [];
  const patch = (a: number[], b: number[], c: number[], d: number[]) =>
    positions.push(...a, ...b, ...c, ...c, ...d, ...a);
  for (const sign of [-1, 1]) {
    const point = (y: number, f: number) => {
      const { left } = formulaSection(v, y);
      const [x, z] = left[2],
        [x2, z2] = left[3];
      return [sign * (x + (x2 - x) * f), y, z + (z2 - z) * f + 0.6];
    };
    for (let j = 0; j < 60; j++) {
      const at = (i: number, r: number) =>
        point(
          -v.wheelbase * (0.26 + i * 0.008),
          0.09 + i * 0.009 + r * (1 - i / 60),
        );
      patch(at(j, 0), at(j, 0.23), at(j + 1, 0.23), at(j + 1, 0));
    }
    for (let j = 0; j < 20; j++) {
      const pt = (i: number, offset: number) => {
        const y = v.overhang - 2 - i * 1.9;
        const section = formulaSection(v, y);
        return [sign * (2 + i * 0.19 + offset), y, section.top + 0.6];
      };
      patch(pt(j, 0), pt(j, 2.8), pt(j + 1, 2.8), pt(j + 1, 0));
    }
  }
  // Slanted digits along the flat axle bridge. No font download is needed.
  const number = String(v.raceNumber);
  const strokes = [
    "abcdef",
    "bc",
    "abdeg",
    "abcdg",
    "bcfg",
    "acdfg",
    "acdefg",
    "abc",
    "abcdefg",
    "abcdfg",
  ];
  const lines = [
    [0, 0, 9, 2],
    [7, 0, 2, 10],
    [7, 10, 2, 10],
    [0, 18, 9, 2],
    [0, 10, 2, 10],
    [0, 0, 2, 10],
    [0, 9, 9, 2],
  ];
  for (const [index, digit] of [...number].entries()) {
    const at = (x: number, y: number) => {
      const px =
        x + index * 11 - (number.length * 11 - 2) / 2 - 0.14 * (y - 10);
      return [px, 10 - y, formulaSection(v, 0).top + 0.4];
    };
    lines.forEach(([x, y, w, h], i) => {
      if (strokes[+digit].includes("abcdefg"[i]))
        patch(at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h));
    });
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.computeVertexNormals();
  return g;
}

export function formulaVisuals(v: Vehicle) {
  const dark = "#202a39";
  const parts = [
    ...details,
    v.kiosk ? ("Camera cradle" as const) : ("Cockpit tub" as const),
  ].map((name) => ({
    geo: detail(v, name),
    color:
      name === "Airbox" ? v.paint : name === "Halo" ? v.formulaAccent : dark,
  }));
  parts.push({ geo: livery(v), color: v.formulaAccent });
  const span = wingSpan(v);
  for (const sign of [-1, 1]) {
    parts.push({
      geo: new T.BoxGeometry(3, 18, 2).translate(
        sign * (span / 2 - 1),
        v.overhang - 10,
        v.sill + (v.formulaStyle === "Kiosk" ? 12 : 11),
      ),
      color: v.paint,
    });
    const rearSpan = rearWingSpan(v);
    parts.push({
      geo: new T.BoxGeometry(1.2, 27, 19).translate(
        sign * (rearSpan / 2 + 1),
        -v.wheelbase - tail(v) + 15,
        v.roof + v.cowlRise + 4,
      ),
      color: v.paint,
    });
    parts.push({
      geo: new T.BoxGeometry(35, 3, 1).translate(
        sign * 62,
        v.overhang - 4,
        v.sill + 0.2,
      ),
      color: v.formulaAccent,
    });
  }
  const cy = (-v.wheelbase * v.cabin) / 100 - 49;
  parts.push({
    geo: new T.CylinderGeometry(9.9, 9.9, 1, 24)
      .scale(1, 1, 0.8)
      .translate(0, cy - 7.6, formulaSection(v, cy).top + 17),
    color: dark,
  });
  return parts;
}
