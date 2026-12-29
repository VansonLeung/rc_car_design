import { screwLift, holes, contour, margin, rangeAt } from "./outline";
import { designedDeck, type DeckPiece } from "./chassisCad";
import { withEquipment, envelopeAt } from "./adaptive";
import { Rulers, measure, type Measure, type RulerHandle } from "./Rulers";
import { formulaVisuals } from "./formulaParts";
import { tail } from "./formula";
import { harness, type WiringView } from "./kiosk";
import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { applySurface, SurfaceMaps } from "./surfaces";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { SVGRenderer } from "three/examples/jsm/renderers/SVGRenderer.js";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Scan, Box, Move3D } from "lucide-react";
import { bar, deck, imported, shell } from "./fabrication";
import { bracket, bracketGeometry } from "./brackets";
import { positionPart } from "./placement";
import { referenceLab } from "./scaling";
import {
  deckPose,
  hardwareScale,
  servo,
  drive,
  download,
  rad,
  type LabProps,
} from "./vehicle";
import { definition, templates, type Component } from "./parts";
import { geometry } from "./componentGeometry";
import {
  inspectWheel,
  sleeveSegments,
  wheelProfile,
  type WheelInspection,
} from "./wheelContact";
import { hubFrame } from "./hub";
import { config, fixedHub, type Corner } from "./suspension";
import type { Point } from "./model";

type SceneOptions = {
  lab: LabProps;
  body: boolean;
  explode: number;
  opacity: number;
  selected: number;
  hardware: boolean;
  animateDrive?: boolean;
  cutaway?: boolean;
  wiring?: WiringView;
  mounts?: import("./mounts").Kit;
  lift?: number;
  focus?: string;
  hide?: string[];
  solo?: boolean;
  pick?: (id: string) => void;
  preview?: Component;
  deckPiece?: DeckPiece;
  dimensioned?: boolean;
  measure?: Measure;
  axleView?: "F" | "R";
  wheelsOff?: boolean;
  hubView?: Corner;
  ghost?: boolean;
};
const dark = 0x1e2835,
  carbon = 0x303b48,
  steel = 0xa6b4c1,
  orange = 0xff772f,
  teal = 0x37b6b3;
export function buildCar(
  {
    lab,
    body,
    explode: e,
    opacity,
    selected,
    hardware,
    animateDrive,
    cutaway = true,
    wiring = "all",
    mounts,
    lift = 0,
    focus,
    hide,
    solo,
    ghost,
    axleView,
    wheelsOff,
  }: SceneOptions,
  meshes: Map<string, T.BufferGeometry>,
  showHits = false,
  maps?: SurfaceMaps,
) {
  const unit = hardwareScale(lab.v),
    rise = body ? lift / unit : 0;
  if (unit !== 1) lab = referenceLab(lab);
  const inspections: WheelInspection[] = [];
  const { v, g, command, rows } = lab,
    car = new T.Group();
  const rotors: T.Group[] = [];
  const gears: { mesh: T.Mesh; rate: number }[] = [];
  const shafts: T.Group[] = [];
  let tag = "deck";
  const paint = (color: T.ColorRepresentation) =>
    new T.MeshStandardMaterial({
      color,
      roughness: 0.54,
      metalness: 0.19,
      flatShading: true,
    });
  function part(
    geometry: T.BufferGeometry,
    color: T.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    root: T.Object3D = car,
  ) {
    const m = new T.Mesh(geometry, paint(color));
    m.userData.part = tag;
    m.position.set(x, y, z);
    root.add(m);
    return m;
  }
  const box = (
    w: number,
    l: number,
    h: number,
    x: number,
    y: number,
    z: number,
    color: T.ColorRepresentation,
    root: T.Object3D = car,
  ) => part(new T.BoxGeometry(w, l, h), color, x, y, z, root);
  const cyl = (
    r: number,
    l: number,
    x: number,
    y: number,
    z: number,
    color: T.ColorRepresentation,
    root = car,
    n = 32,
  ) => {
    const m = part(new T.CylinderGeometry(r, r, l, n), color, x, y, z, root);
    m.rotation.x = Math.PI / 2;
    return m;
  };
  const axle = (
    r: number,
    l: number,
    x: number,
    y: number,
    z: number,
    color: T.ColorRepresentation,
    root = car,
    n = 32,
  ) => {
    const m = cyl(r, l, x, y, z, color, root, n);
    m.rotation.set(0, 0, Math.PI / 2);
    return m;
  };
  // A selectable assembly also owns its fasteners. Only the part solid
  // should receive a tyre, arm or bearing texture.
  const primaryParts = new Set<string>();
  const model = (key: string, fallback: () => T.BufferGeometry) => {
    try {
      const geo = geometry(definition(lab, key));
      primaryParts.add(key);
      geo.userData.primary = true;
      return geo;
    } catch {
      return fallback();
    }
  };
  const beam = (a: T.Vector3, b: T.Vector3, r: number, c: number, n = 12) => {
    const m = cyl(r, a.distanceTo(b), 0, 0, 0, c, car, n);
    m.position.lerpVectors(a, b, 0.5);
    m.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      b.clone().sub(a).normalize(),
    );
    return m;
  };
  const ball = (v: T.Vector3, r: number, c: number) =>
    part(new T.SphereGeometry(r, 16, 10), c, v.x, v.y, v.z);
  function rod(
    key: string,
    a: Point,
    b: Point,
    z: number,
    c: number,
    endZ = z,
  ) {
    tag = key;
    const l = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const A = new T.Vector3(...a, z + 1.5),
      B = new T.Vector3(...b, endZ + 1.5);
    if (l > v.screw + 0.5) {
      const m = part(
        model(key, () => bar(l, v.screw)),
        c,
        a[0],
        a[1],
        z,
      );
      m.rotation.order = "ZYX";
      m.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]);
      m.rotation.y = -Math.atan2(endZ - z, l);
      if (key === "tie" || key === "arm")
        m.scale.x = A.distanceTo(B) / (key === "arm" ? g.arm : g.rod);
    }
    for (const pt of [A, B]) {
      cyl(1.3, 8, pt.x, pt.y, pt.z, steel, car, 10);
      ball(pt.clone().add(new T.Vector3(0, 0, 2.3)), 2.2, steel);
      cyl(1.6, 1, pt.x, pt.y, pt.z + 4.2, dark, car, 6);
    }
  }
  const h = v.clearance + v.thickness,
    R = g.diameter / 2,
    L = v.wheelbase,
    w = v.deck / 2;
  const pose = deckPose(v);
  // Rotate rigid deck-mounted batches together about the front underside.
  // Axles, steering rack, drivetrain and body keep their own ground datum.
  function tiltFrom(first: number) {
    if (!pose.angle) return;
    for (const mesh of car.children.slice(first)) {
      const pt = pose.point(mesh.position.y, mesh.position.z);
      mesh.position.y = pt.y;
      mesh.position.z = pt.z;
      mesh.rotateOnWorldAxis(new T.Vector3(1, 0, 0), pose.angle);
    }
  }
  const deckMesh = part(deck(v, axleView), carbon, 0, 0, v.clearance);
  if (v.chassis?.build === "Double deck") {
    try {
      part(
        designedDeck(v, "Upper deck"),
        carbon,
        0,
        0,
        h + v.chassis.height + e,
      );
    } catch {
      /* Base deck remains visible while editing. */
    }
  }
  const outline = contour(v);
  const s = servo(v, g, command, rows),
    p = s.pose,
    driveInfo = drive(v, g, 0, lab.workshop);
  const shaftDirection = driveInfo.bevel ? 1 : driveInfo.axis[0];
  // Crossmembers and axle carriers show the mechanical interfaces.
  const beamZ = h + 3 + e * 0.3;
  const nose = Math.min(g.railMax, 42);
  box(Math.min(v.bodyW * 0.73, g.pivot * 1.7), 10, 8, 0, nose, beamZ, carbon);
  box(
    Math.min(v.bodyW * 0.7, g.pivot * 1.62),
    5,
    4,
    0,
    nose + 6,
    beamZ + 2,
    dark,
  );
  const [lo, hi] = rangeAt(outline, -L + 16);
  const rearWidth = v.chassis && hi > lo ? Math.min(-lo, hi) : w;
  box(Math.max(4, rearWidth * 1.8), 9, 4, 0, -L + 16, h + 2 + e * 0.25, carbon);
  for (const sign of [-1, 1]) {
    const railX = (sign < 0 ? g.leftX : g.rightX) + g.railWidth / 2;
    box(
      g.railWidth,
      g.railMax - g.railMin,
      6,
      railX,
      (g.railMin + g.railMax) / 2,
      h + 3 + e * 0.3,
      teal,
    );
    for (const y of [g.railMin + 4, g.railMax - 4])
      cyl(1.7, 1, railX, y, h + 6 + e * 0.3, steel, car, 8);
    if (!v.chassis)
      box(5, L - 80, 5, sign * (w - 4), -L * 0.5, h + 2.5, 0x475669);
    tag = "screw";
    for (const [x, y, r] of holes(v, outline)) {
      if (sign * x <= 0 || (v.chassis && margin(outline, [x, y]) <= r))
        continue;
      const screw = definition(lab, "screw");
      part(
        model("screw", () => new T.BoxGeometry(3, 3, 6)),
        steel,
        x,
        y,
        h + screwLift(v) - screw.values.length + e * 0.5,
      );
    }
    tag = "deck";
  }
  tiltFrom(0);
  if (hardware) {
    const servoStart = car.children.length;
    tag = "servo";
    const z = h + e,
      sz = z + v.servoH;
    box(
      v.servoW,
      v.servoD,
      v.servoH,
      v.servoX + v.servoW / 4,
      v.servoY,
      z + v.servoH / 2,
      0x21496b,
    );
    box(
      v.servoW + 6,
      v.servoD,
      2,
      v.servoX + v.servoW / 4,
      v.servoY,
      sz - 5,
      0x192c40,
    );
    cyl(5, 4, v.servoX, v.servoY, sz + 2, steel);
    for (const sign of [-1, 1]) {
      const sx = v.servoX + v.servoW / 4 + sign * (v.servoW / 2 + 2);
      box(
        4,
        v.servoD,
        Math.max(4, v.servoH - 6),
        sx,
        v.servoY,
        z + (v.servoH - 6) / 2,
        carbon,
      );
      for (const j of [-1, 1])
        cyl(1.6, 2, sx, v.servoY + j * v.servoD * 0.3, sz - 3, steel, car, 6);
    }
    rod("horn", [v.servoX, v.servoY], [s.x, s.y], sz + 4, 0x51a4eb);
    tiltFrom(servoStart);
    const linkStart = pose.point(s.y, sz + 7);
    rod(
      "link",
      [s.x, linkStart.y],
      [s.rack, s.tipY],
      linkStart.z,
      s.error ? 0xe25546 : steel,
    );
    const rackZ = R + 8 + e;
    tag = "rack";
    part(
      model("rack", () => new T.BoxGeometry(g.rack * 2, 5, 4)),
      orange,
      s.rackPosition - g.rack,
      g.rackY,
      rackZ - 2,
    );
    cyl(
      1.6,
      Math.abs(linkStart.z - rackZ) + 4,
      s.rackPosition,
      g.rackY,
      (linkStart.z + rackZ) / 2,
      steel,
    );
    const wheel = (
      frame: ReturnType<typeof hubFrame>,
      sign: number,
      offset: number,
      front: boolean,
      upright: number,
      driven = false,
    ) => {
      const { root, point } = frame;
      car.add(root);
      const carrier = definition(lab, "knuckle").values;
      const bearing = definition(lab, "bearing").values;
      const hex = definition(lab, "hex").values;
      const shaftRadius = bearing.bore / 2;
      // The carrier plate is drawn in XY and extruded along Z. Map its
      // width to local Y, height to local Z and bore axis to local X.
      tag = "knuckle";
      const plate = part(
        model("knuckle", () => new T.BoxGeometry(17, 25, 8)),
        carbon,
        -carrier.depth / 2,
        0,
        0,
        root,
      );
      plate.quaternion.set(0.5, 0.5, 0.5, 0.5);
      for (const end of [-1, 1]) {
        const eye = end * (carrier.height / 2 - carrier.screw / 2 - 1);
        const socket = (end * upright) / 2;
        axle(carrier.screw / 2, carrier.depth + 2, 0, 0, eye, steel, root, 18);
        // Forks stay clear of the bearing bore.
        for (const side of [-1, 1]) {
          const a = new T.Vector3(
            (side * carrier.depth) / 2,
            0,
            eye,
          ).applyMatrix4(root.matrix);
          beam(a, point(0, socket), 1.65, 0x7493b2);
        }
        ball(point(0, socket), 3.1, steel);
      }
      tag = "bearing";
      const ring = part(
        model("bearing", () => new T.TorusGeometry(4, 1)),
        steel,
        -bearing.depth / 2,
        0,
        0,
        root,
      );
      ring.rotation.y = Math.PI / 2;
      const inside = Math.max(carrier.depth, bearing.depth) / 2;
      const sleeve = (
        outside: number,
        inside: number,
        start: number,
        end: number,
        c: number,
      ) => {
        if (outside <= inside || end <= start) return;
        const path = new T.Shape();
        path.absarc(0, 0, outside, 0, Math.PI * 2, false);
        const bore = new T.Path();
        bore.absarc(0, 0, inside, 0, Math.PI * 2, true);
        path.holes.push(bore);
        const shape = new T.ExtrudeGeometry(path, {
          depth: end - start,
          bevelEnabled: false,
          curveSegments: sleeveSegments,
        });
        part(shape, c, sign * start, 0, 0, root).rotation.y =
          (sign * Math.PI) / 2;
      };
      for (const side of [-1, 1]) {
        const face = (side * carrier.depth) / 2;
        if (carrier.depth > bearing.depth)
          sleeve(
            bearing.od / 2,
            shaftRadius,
            Math.min(face, (side * bearing.depth) / 2),
            Math.max(face, (side * bearing.depth) / 2),
            steel,
          );
        sleeve(
          (shaftRadius + bearing.od / 2) / 2,
          shaftRadius + 0.25,
          face - 0.15,
          face + 0.15,
          dark,
        );
      }
      const innerEnd = -inside - (front ? 2 : 5);
      const firstRotatingPart = root.children.length;
      const hexStart = offset - hex.depth;
      const web = offset + 2;
      const end = web + 5 + e * 0.46;
      const start = Math.min(innerEnd, hexStart - 1);
      axle(
        shaftRadius,
        Math.max(0.1, end - start),
        (sign * (start + end)) / 2,
        0,
        0,
        steel,
        root,
      );
      axle(
        shaftRadius + 1.1,
        1.6,
        sign * (innerEnd + 0.8),
        0,
        0,
        orange,
        root,
        12,
      );
      if (hexStart > inside)
        sleeve(shaftRadius + 1.2, shaftRadius, inside, hexStart, steel);
      tag = "hex";
      part(
        model("hex", () => new T.BoxGeometry(6, 6, 3)),
        orange,
        sign * hexStart,
        0,
        0,
        root,
      ).rotation.y = (sign * Math.PI) / 2;
      const {
        rim,
        barrel,
        lip: lipRadius,
        lipHalf,
        boss,
        spokeStart,
        spokeEnd,
        spokeX,
        spokeHalf,
        spokeWidth,
      } = wheelProfile(lab);
      const centre = offset + e * 0.46;
      tag = "tyre";
      part(
        model("tyre", () =>
          new T.CylinderGeometry(R, R, g.width, 48)
            .rotateX(Math.PI / 2)
            .translate(0, 0, g.width / 2),
        ),
        0x151c24,
        sign * centre - g.width / 2,
        0,
        0,
        root,
      ).rotation.y = Math.PI / 2;
      // A hollow barrel and annular wheel boss leave the axle visible
      // from both sides. The spokes meet the boss on its outer face.
      sleeve(rim, barrel, centre - g.width / 2, centre + g.width / 2, 0x4e6075);
      for (const edge of [-1, 1]) {
        const lip = centre + (edge * g.width) / 2;
        sleeve(lipRadius, barrel, lip - lipHalf, lip + lipHalf, steel);
      }

      sleeve(boss, shaftRadius, centre, centre + 3.6, 0x899aad);
      for (let j = 0; j < 7; j++) {
        const t = (j * 2 * Math.PI) / 7;
        const d = (spokeEnd + spokeStart) / 2;
        box(
          spokeWidth,
          Math.max(0.25, spokeEnd - spokeStart),
          2 * spokeHalf,
          sign * (centre + spokeX),
          d * Math.cos(t),
          d * Math.sin(t),
          0xa9bed0,
          root,
        ).rotation.x = t;
      }
      for (let j = 0; j < 24; j++) {
        const t = (j * Math.PI) / 12;
        box(
          g.width * 0.93,
          1.5,
          0.65,
          sign * centre,
          R * Math.cos(t),
          R * Math.sin(t),
          0x30373c,
          root,
        ).rotation.x = t;
      }
      tag = "hex";
      axle(
        shaftRadius + 1.8,
        2.3,
        sign * (centre + 4.8),
        0,
        0,
        orange,
        root,
        6,
      );
      axle(shaftRadius * 0.72, 0.5, sign * (centre + 7), 0, 0, dark, root, 12);
      if (driven && animateDrive) {
        const rotor = new T.Group();
        rotor.add(...root.children.slice(firstRotatingPart));
        root.add(rotor);
        rotors.push(rotor);
      }
      return point(innerEnd);
    };
    if (v.tagGap > 0) {
      const y = -L - v.tagGap;
      tag = "deck";
      box(v.deck, 12, 6, 0, y, pose.at(y) + 3, carbon).rotation.x = pose.angle;
      for (const side of [-1, 1]) {
        const x = side * (v.track / 2 - 8);
        const frame = hubFrame(fixedHub, 0, side, 0, x, y, R);
        wheel(frame, side, 8, false, fixedHub.upright);
        tag = "deck";
        beam(
          new T.Vector3(side * w * 0.75, y, pose.at(y) + 3),
          new T.Vector3(x, y, R),
          5,
          carbon,
        );
      }
    }
    for (const sign of [-1, 1]) {
      const wh = (p?.wheels ?? p?.preview)?.[sign === 1 ? 1 : 0];
      const px = sign * g.pivot;
      for (const front of [true, false]) {
        const corner = ((front ? "F" : "R") +
          (sign === 1 ? "R" : "L")) as Corner;
        const sprung = lab.workshop.suspension !== false;
        const setup = sprung ? config(lab.workshop, corner) : fixedHub;
        const baseX = front ? px : sign * (v.track / 2 - 8);
        const baseY = front ? 0 : -L;
        const frame = hubFrame(
          setup,
          sprung ? lab.travel[corner] : 0,
          sign,
          front ? (wh?.angle ?? 0) : 0,
          baseX,
          baseY,
          R + e * 0.4,
        );
        const { pose: kin, joint: vec } = frame;

        const axleId = front ? "FL" : "RL";
        const cv = wheel(
          frame,
          sign,
          front ? g.offset : 8,
          front,
          setup.upright,
          !front,
        );
        const firstLink = car.children.length;
        if (!sprung) {
          tag = "deck";
          const b = bracket(lab, corner);
          const dz = e * 0.3;
          for (const kind of ["Rail block", "Slotted plate"] as const) {
            const plate = kind === "Slotted plate";
            const x =
              sign > 0
                ? plate
                  ? b.face
                  : b.inner
                : -(plate ? b.face + b.depth : b.face);
            const mesh = part(
              bracketGeometry(b, kind),
              b.issue ? 0xe44741 : plate ? 0x507799 : carbon,
              x,
              b.y,
              dz,
            );
            mesh.quaternion.set(0.5, 0.5, 0.5, 0.5);
            mesh.userData.bracket = corner + " " + kind;
          }
          for (const dy of [-b.pitch, b.pitch]) {
            const length = b.face + b.depth - b.inner;
            axle(
              1.4,
              length,
              sign * (b.inner + length / 2),
              b.y + dy,
              b.bolt + dz,
              steel,
            );
            axle(
              2.6,
              1.5,
              sign * (b.face + b.depth + 0.75),
              b.y + dy,
              b.bolt + dz,
              orange,
              car,
              6,
            );
          }
          for (const end of [-1, 1]) {
            const socket = frame.point(0, (end * setup.upright) / 2);
            const root = new T.Vector3(
              sign * (b.face + b.depth),
              b.y,
              socket.z,
            );
            // Leave space beside the clamp heads before turning in to the rear hub.
            if (!front) {
              const elbow = root.clone().setX(root.x + sign * 6);
              beam(root, elbow, 2.6, 0x6887a3);
              ball(elbow, 2.6, 0x6887a3);
              beam(elbow, socket, 2.6, 0x6887a3);
            } else beam(root, socket, 2.6, 0x6887a3);
            cyl(1.8, 6, socket.x, socket.y, socket.z, steel);
          }
        } else {
          for (const k of ["lower", "upper"]) {
            tag = axleId + k;
            const spec = definition(lab, tag);
            const inner = k === "lower" ? kin.l : kin.top,
              outer = k === "lower" ? kin.bottom : kin.high;
            const a = vec(inner),
              b = vec(outer),
              spread = spec.values.spread;
            const arm = part(
              model(tag, () => new T.BoxGeometry(30, 10, 3)),
              k === "lower" ? teal : 0x78b6bd,
              a.x,
              a.y,
              a.z,
            );
            arm.rotation.order = "ZYX";
            arm.rotation.z = sign > 0 ? 0 : Math.PI;
            arm.rotation.y = -Math.atan2(b.z - a.z, Math.abs(b.x - a.x));
            arm.scale.x = a.distanceTo(b) / spec.values[k];
            for (const j of [-1, 1]) {
              const pivot = vec(inner, (j * spread) / 2);
              ball(pivot, 2.6, steel);
              beam(
                pivot,
                new T.Vector3(pivot.x, pivot.y, pose.at(pivot.y) + e * 0.3),
                2.2,
                carbon,
              );
            }
            beam(
              vec(inner, -spread * 0.72),
              vec(inner, spread * 0.72),
              1.4,
              steel,
            );
          }
          tag = axleId + "shock";
          const foot = vec(kin.pickup, 6),
            mount = vec(kin.mount, 6);
          beam(vec(kin.l, 6), mount, 3, carbon);
          beam(vec(kin.pickup, -4), foot, 1.45, steel);
          beam(foot, mount, 1.4, steel);
          const radius = definition(lab, tag).values.od / 2;
          beam(foot.clone().lerp(mount, 0.45), mount, radius, 0x305379);
          const coil: T.Vector3[] = [];
          const line = mount.clone().sub(foot).normalize();
          const side = new T.Vector3(line.z, 0, -line.x);
          for (let i = 0; i <= 96; i++) {
            const phase = (i * Math.PI) / 6;
            const pt = foot
              .clone()
              .lerp(mount, 0.1 + (0.8 * i) / 96)
              .addScaledVector(side, (radius + 0.7) * Math.cos(phase));
            pt.y += (radius + 0.7) * Math.sin(phase);
            coil.push(pt);
          }
          part(
            new T.TubeGeometry(
              new T.CatmullRomCurve3(coil),
              100,
              0.62,
              6,
              false,
            ),
            0xffaf4a,
            0,
            0,
            0,
          );
          for (const a of [mount, foot]) ball(a, 3.4, steel);
        }
        if (front && wh) {
          const armBase = frame.point(0, 6.5 + e * 0.6);
          const tip = new T.Vector3(0, -g.arm, 6.5 + e * 0.6).applyMatrix4(
            frame.root.matrix,
          );
          const hole: Point = [tip.x, tip.y];
          rod(
            "arm",
            [armBase.x, armBase.y],
            hole,
            armBase.z - 1.5,
            orange,
            tip.z - 1.5,
          );
          rod(
            "tie",
            wh.rodEnd ?? hole,
            [s.rackPosition + sign * g.rack, g.rackY],
            tip.z + 3.5,
            steel,
            rackZ + 2,
          );
        }
        if (front && !e && axleView !== "R") {
          const result = inspectWheel(
            lab,
            sign,
            wh?.angle ?? 0,
            frame.root.matrix,
            car.children.slice(firstLink),
            s.error ||
              (!wh
                ? "No solved steering pose"
                : kin.invalid
                  ? "Unreachable suspension"
                  : undefined),
          );
          inspections.push(result);
          if (showHits && result.contacts.length)
            frame.root.traverse((obj) => {
              if (obj.userData.part === "tyre") obj.userData.ghostWheel = true;
            });
        }
        if (!front) {
          tag = "output";
          const cup = new T.Vector3(
            ...(sign < 0 ? driveInfo.left : driveInfo.right),
          );
          beam(cup, cv, 2.1, steel);
          ball(cup, 3.9, 0x6698b0);
          ball(cv, 3.6, 0x6698b0);
          beam(
            cup.clone().lerp(cv, 0.09),
            cup.clone().lerp(cv, 0.23),
            3.4,
            dark,
          );
        }
      }
      tag = "rack";
      const rackBase = pose.at(g.rackY);
      box(
        9,
        6,
        Math.max(3, Math.abs(rackZ - rackBase - 2)),
        sign * g.rack * 0.5,
        g.rackY,
        (rackZ + rackBase - 2) / 2,
        carbon,
      );
      box(
        8,
        Math.abs(g.rackY) + 8,
        6,
        sign * g.rack * 0.5,
        g.rackY / 2,
        h + 3 + e * 0.3,
        carbon,
      );
      tiltFrom(car.children.length - 1);
    }
    // A spool locks both shafts. The optional differential carries
    // separate output cups, side gears and a cross pin inside the cage.
    tag = "output";
    const d = driveInfo;
    const output = new T.Vector3(...d.output);
    const shaftAxis = new T.Vector3(...d.axis);
    const shaftPoint = (t: number) =>
      output.clone().addScaledVector(shaftAxis, t);
    const X = new T.Vector3(1, 0, 0);
    const along = (
      origin: T.Vector3,
      dir: T.Vector3,
      from: number,
      to: number,
      r: number,
      color: number,
      n = 32,
    ) =>
      beam(
        origin.clone().addScaledVector(dir, from),
        origin.clone().addScaledVector(dir, to),
        r,
        color,
        n,
      );
    const cone = (
      origin: T.Vector3,
      dir: T.Vector3,
      axial: number,
      r1: number,
      r2: number,
      length: number,
      color: number,
    ) => {
      const pos = origin.clone().addScaledVector(dir, axial);
      const mesh = part(
        new T.CylinderGeometry(r2, r1, length, 24),
        color,
        pos.x,
        pos.y,
        pos.z,
      );
      mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
    };
    const half = d.caseWidth / 2,
      caseR = d.caseDiameter / 2;
    if (d.open) {
      along(output, new T.Vector3(0, 0, 1), -caseR, caseR, 1.3, steel);
      for (const sign of [-1, 1]) {
        along(output, X, sign * (half - 2), sign * half, caseR, 0x57728a);
        cone(
          output,
          X.clone().multiplyScalar(sign),
          half * 0.44,
          caseR * 0.32,
          caseR * 0.62,
          half * 0.53,
          steel,
        );
        cone(
          output,
          new T.Vector3(0, 0, sign),
          caseR * 0.52,
          caseR * 0.19,
          caseR * 0.37,
          caseR * 0.36,
          orange,
        );
        for (const j of [-1, 1]) {
          const start = output
            .clone()
            .add(new T.Vector3(0, caseR * 0.7 * sign, caseR * 0.61 * j));
          along(start, X, -half, half, 1.25, 0x6586a3, 10);
        }
      }
    } else {
      along(output, X, -half, half, caseR, 0x58748c, 12);
      along(output, X, -2, 2, caseR + 1, orange);
    }
    for (const sign of [-1, 1]) {
      const cupX = (sign < 0 ? d.left : d.right)[0] - v.driveX;
      along(
        output,
        X,
        sign * half,
        cupX,
        definition(lab, "spur").values.bore / 2,
        steel,
      );
      along(output, X, cupX - sign * 4, cupX, 4.2, steel, 12);
      const x = v.driveX + sign * (half + 2);
      const base = pose.at(-L);
      box(
        4,
        10,
        Math.max(1, Math.abs(R - base)),
        x,
        -L,
        (base + R) / 2,
        carbon,
      );
      box(4, 23, 4, x, -L + 9, pose.at(-L + 9), carbon).rotation.x = pose.angle;
    }
    if (d.bevel) {
      cone(output, shaftAxis, caseR + 2, 8, 5, 5, steel);
      along(
        output,
        shaftAxis,
        caseR - 1,
        v.gearPlane + 3,
        definition(lab, "spur").values.bore / 2,
        steel,
      );
      // Housing models the right angle transfer as a single final stage.
      const flange = shaftPoint(caseR + 4);
      along(flange, shaftAxis, -1, 1, 6, orange);
    }

    for (const [index, motor] of d.motors.entries()) {
      tag = "motor";
      const face = new T.Vector3(...motor.face).addScaledVector(shaftAxis, e);
      const brushed = v.motorCode !== "Brushless";
      const open = animateDrive && cutaway;
      const radius = v.motorD / 2,
        length = v.motorL;
      const can = brushed ? 0xb6bcc0 : 0x475564;
      // Local Y follows the shaft. Keep the inspection window facing up,
      // including on inclined drives. Only the armature and shaft rotate.
      const up = new T.Vector3(0, 0, 1).projectOnPlane(shaftAxis);
      if (up.lengthSq() < 1e-8) up.set(1, 0, 0);
      up.normalize();
      const basis = new T.Matrix4().makeBasis(
        shaftAxis.clone().cross(up),
        shaftAxis,
        up,
      );
      const shaft = new T.Group();
      shaft.position.copy(face);
      shaft.setRotationFromMatrix(basis);
      shaft.name = "Motor shaft";
      car.add(shaft);
      shafts.push(shaft);
      part(
        new T.CylinderGeometry(v.shaftD / 2, v.shaftD / 2, 10, 24),
        steel,
        0,
        -4,
        0,
        shaft,
      );
      box(
        v.shaftD * 0.4,
        7,
        v.shaftD * 0.08,
        0,
        -5.5,
        v.shaftD * 0.48,
        orange,
        shaft,
      );
      if (open) {
        along(face, shaftAxis, 0, length * 0.13, radius, can, 48);
        along(face, shaftAxis, length * 0.83, length, radius, can, 48);
        const wall = part(
          new T.CylinderGeometry(
            radius,
            radius,
            length * 0.7,
            32,
            1,
            true,
            Math.PI / 2,
            Math.PI,
          ),
          can,
          ...face
            .clone()
            .addScaledVector(shaftAxis, length * 0.48)
            .toArray(),
        );
        wall.setRotationFromMatrix(basis);
        part(
          new T.CylinderGeometry(
            radius * 0.82,
            radius * 0.82,
            length * 0.72,
            32,
          ),
          dark,
          0,
          length * 0.48,
          0,
          shaft,
        );
        // A marked shaft end is visible even looking straight down the axis.
        part(
          new T.CylinderGeometry(radius * 0.35, radius * 0.35, 0.6, 24),
          steel,
          0,
          length + 1.3,
          0,
          shaft,
        );
        box(
          radius * 0.14,
          0.08,
          radius * 0.29,
          0,
          length + 1.63,
          radius * 0.15,
          dark,
          shaft,
        );
        for (let j = 0; j < 6; j++) {
          const arc = new T.CylinderGeometry(
            radius * 0.86,
            radius * 0.86,
            length * 0.64,
            12,
            1,
            true,
            (j * Math.PI) / 3,
            Math.PI * 0.265,
          );
          part(
            arc,
            j === 0 ? 0x93fff0 : brushed ? 0xe98643 : 0x6d9ed1,
            0,
            length * 0.48,
            0,
            shaft,
          );
        }
      } else along(face, shaftAxis, 0, length, radius, can, 48);
      if (v.kiosk && !brushed) {
        for (const side of [-1, 0, 1]) {
          const terminal = face
            .clone()
            .addScaledVector(
              new T.Vector3(shaftAxis.y, -shaftAxis.x, 0).normalize(),
              side * v.motorD * 0.26,
            );
          along(terminal, shaftAxis, v.motorL, v.motorL + 3, 1.1, 0xe8b168);
        }
      }
      if (brushed) {
        for (const side of [-1, 1]) {
          const terminal = face
            .clone()
            .addScaledVector(
              new T.Vector3(shaftAxis.y, -shaftAxis.x, 0).normalize(),
              side * v.motorD * 0.26,
            );
          along(terminal, shaftAxis, v.motorL, v.motorL + 3, 0.9, 0xe8b168);
        }
      } else if (!open)
        for (let i = 0; i < 8; i++)
          along(
            face,
            shaftAxis,
            v.motorL * (0.06 + i * 0.115),
            v.motorL * (0.06 + i * 0.115) + 0.9,
            v.motorD / 2 + 0.5,
            dark,
            48,
          );
      along(
        face,
        shaftAxis,
        v.motorL - 2,
        v.motorL + 1,
        v.motorD / 2 + 0.3,
        brushed ? 0x24282a : 0x305379,
      );
      along(face, shaftAxis, -2, 0, v.motorD * 0.48, 0x507081);
      const anchor = face.clone();
      if (d.bevel) {
        // Offset the bracket from the pinion, especially on vertical motors.
        anchor.x += Math.sign(face.x - output.x || 1) * v.motorD * 0.4;
      }
      const mountFoot = new T.Vector3(anchor.x, anchor.y, z);
      if (mountFoot.distanceTo(anchor) > 1)
        beam(mountFoot, anchor, 2.5, carbon);
      if (mountFoot.y < -L + 10)
        beam(
          mountFoot,
          new T.Vector3(
            Math.max(-w * 0.85, Math.min(w * 0.85, mountFoot.x)),
            -L + 16,
            z,
          ),
          2.5,
          carbon,
        );
      box(12, 10, 3, mountFoot.x, mountFoot.y, z + 1.5, carbon);
      for (const key of ["pinion", "spur"] as const) {
        if (index > 0 && key === "spur") continue;
        tag = key;
        const pin = key === "pinion",
          q = definition(lab, key).values;
        const centre = new T.Vector3(
          ...(pin ? motor.pinion : d.spur),
        ).addScaledVector(shaftAxis, (pin ? e : 0) - q.face / 2);
        const gear = part(
          model(key, () =>
            new T.CylinderGeometry(
              (v.module * v[key]) / 2,
              (v.module * v[key]) / 2,
              q.face,
              48,
            )
              .rotateX(Math.PI / 2)
              .translate(0, 0, q.face / 2),
          ),
          d.issue ? 0xe64938 : pin ? orange : steel,
          ...(centre.toArray() as [number, number, number]),
        );
        const radial = new T.Vector3(...motor.pinion).sub(
          new T.Vector3(...d.spur),
        );
        radial.addScaledVector(shaftAxis, -v.pinionShift).normalize();
        const tangent = shaftAxis.clone().cross(radial);
        gear.quaternion.setFromRotationMatrix(
          new T.Matrix4().makeBasis(radial, tangent, shaftAxis),
        );
        if (pin) {
          const phase =
            index * v.motorSpread * rad * (v.mount === "left" ? 1 : -1);
          gear.rotateZ(
            Math.PI + Math.PI / v.pinion + (phase * v.spur) / v.pinion,
          );
        }
        if (animateDrive) {
          // One witness mark makes rotation readable on a symmetric gear.
          const r = (v.module * v[key]) / 2;
          box(
            r * 0.23,
            r * 0.14,
            q.face + 0.04,
            r * 0.79,
            0,
            q.face / 2,
            pin ? 0xfdf6ce : orange,
            gear,
          );
          gears.push({
            mesh: gear,
            rate: shaftDirection * (pin ? 1 : -v.pinion / v.spur),
          });
        }
      }
    }
    const electronicsStart = car.children.length;
    tag = "battery";
    if (v.packForm === "18650") {
      const cellW = v.packW / v.series;
      for (let i = 0; i < v.series; i++) {
        const cell = cyl(
          Math.min(v.packH, cellW) * 0.5,
          v.packL,
          v.packX - v.packW / 2 + cellW * (i + 0.5),
          v.packY,
          z + v.packH / 2,
          0x388679,
        );
        cell.rotation.x = 0;
      }
    } else
      box(
        v.packW,
        v.packL,
        v.packH,
        v.packX,
        v.packY,
        z + v.packH / 2,
        v.packForm === "Pouch" ? 0x9da8b1 : 0x243343,
      );
    for (const sign of [-1, 1])
      box(
        v.packW + 1,
        v.packL * 0.1,
        v.packH + 1,
        v.packX,
        v.packY + sign * 0.32 * v.packL,
        z + v.packH / 2,
        0x101820,
      );
    box(v.packW * 0.8, v.packL * 0.32, 1, v.packX, v.packY, z + v.packH, teal);
    tag = "deck";
    if (v.kiosk) {
      for (const sign of [-1, 1])
        box(
          7,
          5,
          2,
          v.packX + sign * v.packW * 0.25 + 1,
          v.packY + v.packL * 0.4,
          z + v.packH - 0.7,
          sign < 0 ? dark : 0xe74d3d,
        );
      tag = "esc";
      const { escX: x, escY: y, escW: width, escL: length, escH: height } = v;
      box(width, length, height * 0.78, x, y, z + height * 0.39, 0x204668);
      for (let i = 0; i < 10; i++)
        box(
          width * 0.045,
          length * 0.59,
          height * 0.22,
          x + (i - 4.5) * width * 0.092,
          y - length * 0.15,
          z + height * 0.89,
          0x78acc6,
        );
      box(
        width * 0.9,
        length * 0.23,
        height * 0.08,
        x,
        y + length * 0.305,
        z + height * 0.82,
        0x112534,
      );
      for (const sign of [-1, 1])
        box(
          width * 0.24,
          length * 0.14,
          height * 0.09,
          x + sign * width * 0.18,
          y + length * 0.305,
          z + height * 0.905,
          sign < 0 ? dark : 0x36c2ac,
        );
      tag = "vtx";
      const { vtxX: tx, vtxY: ty, vtxW: tw, vtxL: tl, vtxH: th } = v;
      box(tw, tl, th * 0.33, tx, ty, z + th * 0.165, 0x187460);
      box(tw * 0.72, tl * 0.6, th * 0.4, tx, ty, z + th * 0.53, dark);
      for (let i = 0; i < 6; i++)
        box(
          tw * 0.056,
          tl * 0.6,
          th * 0.27,
          tx + (i - 2.5) * tw * 0.12,
          ty,
          z + th * 0.865,
          steel,
        );
      box(
        tw * 0.72,
        tl * 0.12,
        th * 0.22,
        tx,
        ty - tl * 0.44,
        z + th * 0.44,
        0xede3ca,
      );
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          cyl(
            1,
            th * 0.12,
            tx + a * tw * 0.43,
            ty + b * tl * 0.39,
            z + th * 0.37,
            0xebbc62,
          );
      tiltFrom(electronicsStart);
      tag = "camera";
      const size = v.cameraSize,
        camY = (-L * v.cabin) / 100,
        base = v.roof + 2 * e + rise;
      if (v.bodyStyle !== "Formula 1" || !body || !opacity)
        for (const sign of [-1, 1])
          box(3, size, 5, sign * (size / 2 - 1), camY, base + 1.5, carbon);
      box(size, size, size, 0, camY, base + 4 + size / 2, 0x253342);
      for (const [radius, depth, offset, color] of [
        [0.38, 0.28, 0.64, dark],
        [0.29, 0.06, 0.8, steel],
        [0.25, 0.04, 0.85, 0x23649c],
      ])
        cyl(
          size * radius,
          size * depth,
          0,
          camY + size * offset,
          base + 4 + size / 2,
          color,
        ).rotation.x = 0;
      if (wiring !== "off")
        for (const wire of harness(lab, e)) {
          if (wiring !== "all" && wire.circuit !== wiring) continue;
          tag = wire.circuit === "video" ? "vtx" : "esc";
          if (wire.to === "Roof camera") {
            // The sensor connector separates beneath the cable opening.
            const join = v.roof + 2 * e - 9;
            wire.curve.points.pop();
            box(6, 4, 3, 0, camY, join - 1.5, 0xd5e1ea);
            box(6, 4, 3, 0, camY, join + 1.5 + rise, 0x37465b);
            cyl(wire.radius, 12, 0, camY, join + rise + 7, wire.color);
          }
          const tube = part(
            new T.TubeGeometry(wire.curve, 48, wire.radius, 8, false),
            wire.color,
            0,
            0,
            0,
          );
          tube.userData.harness = wire.signal;
        }
    } else {
      const ex = w - 14,
        ey = -L * 0.48;
      box(24, 34, 14, ex, ey, z + 7, 0x1e2835);
      for (let i = 0; i < 10; i++)
        box(1.3, 32, 6, ex - 10 + i * 2.25, ey, z + 16, 0x5198b3);
      for (const sign of [-1, 1]) {
        const curve = new T.CatmullRomCurve3([
          new T.Vector3(
            v.packX + sign * 4,
            v.packY + v.packL * 0.45,
            z + v.packH,
          ),
          new T.Vector3(ex, ey + 40 + sign * 4, z + 32),
          new T.Vector3(ex + sign * 4, ey + 14, z + 15),
        ]);
        part(
          new T.TubeGeometry(curve, 20, 1.2, 7, false),
          sign === 1 ? 0xef533e : 0x0e151d,
          0,
          0,
          0,
        );
      }
      tiltFrom(electronicsStart);
    }
  }
  v.parts.forEach((a, i) => {
    tag = "import-" + i;
    const geo = meshes.get(a.stl);
    if (!geo) return;
    const m = part(
      geo,
      !focus && i === selected ? 0xffbe67 : 0x8993dd,
      a.x,
      a.y,
      a.z + e,
    );
    m.scale.setScalar(a.scale);
    m.rotation.set(a.roll * rad, a.pitch * rad, a.yaw * rad);
  });
  if (hardware && mounts && !axleView) {
    for (const p of mounts.pieces) {
      if (
        p.name.endsWith("deck rail") ||
        (p.moving && !body) ||
        (rise && p.name.endsWith("body clip"))
      )
        continue;
      tag = p.moving ? "shell" : "deck";
      const mesh = part(
        p.geo.clone().scale(1 / unit, 1 / unit, 1 / unit),
        p.color,
        0,
        0,
        p.moving ? e * 2 + rise : 0,
      );
      mesh.userData.support = p.name;
    }
  }
  if (body && opacity > 0) {
    tag = "shell";
    const mats = [paint(v.paint), paint(0x182e40), paint(0x202932)];
    for (const m of mats) m.side = T.DoubleSide;
    const skin = new T.Mesh(shell(g, v), mats);
    skin.userData.part = tag;
    skin.userData.printableSkin = true;
    skin.position.z = e * 2 + rise;
    car.add(skin);
    const fitted = withEquipment(v, g);
    const front = v.overhang,
      rear = -L - tail(v),
      sw = v.bodyW,
      bl = e * 2 + rise;
    if (v.bodyStyle === "Formula 1") {
      for (const { geo, color } of formulaVisuals(fitted)) {
        const trim = part(geo, color, 0, 0, bl);
        trim.material.side = T.DoubleSide;
      }
    } else if (v.bodyStyle !== "Drift") {
      const bus = v.bodyStyle === "KMB",
        defender = v.bodyStyle === "Defender";
      const lightZ = v.roof * (bus ? 0.16 : defender ? 0.49 : 0.31);
      for (const dir of [-1, 1]) {
        const y = dir > 0 ? front : rear;
        if (bus || dir < 0) {
          for (const [bottom, top] of bus
            ? [
                [0.29, 0.53],
                [0.63, 0.92],
              ]
            : [[0.59, 0.92]]) {
            box(
              sw * 0.92,
              2,
              v.roof * (top - bottom),
              0,
              y,
              (v.roof * (bottom + top)) / 2 + bl,
              0x172c3e,
            );
            box(
              3,
              3,
              v.roof * (top - bottom),
              0,
              y,
              (v.roof * (bottom + top)) / 2 + bl,
              dark,
            );
          }
        }
        for (const sign of [-1, 1]) {
          box(
            sw * 0.19,
            3,
            13,
            sign * sw * 0.35,
            y,
            lightZ + bl,
            dir === 1 ? 0xf3eaca : 0xed3723,
          );
          if (!bus && dir < 0)
            box(9, 4, 40, sign * sw * 0.43, y, lightZ + bl, 0xc42521);
        }
        box(sw * 0.43, 3, 17, 0, y, lightZ + bl, dark);
        box(sw * 0.91, 6, 10, 0, y, v.sill + 6 + bl, carbon);
        for (let i = -1; i <= 1; i++)
          box(sw * 0.39, 4, 1.5, 0, y, lightZ + i * 4 + bl, steel);
      }
      if (bus) {
        for (const pos of [front * 0.65, -L * 0.51]) {
          const x = -envelopeAt(fitted, pos, sw / 2).width * 0.992;
          box(2, 88, v.roof * 0.48, x, pos, bl + v.roof * 0.27, 0x162833);
          for (const post of [-42, 0, 42])
            box(4, 3, v.roof * 0.48, x, pos + post, bl + v.roof * 0.27, carbon);
          for (const side of [-1, 1])
            box(3, 33, 52, x, pos + side * 21, bl + 66, 0x334a5c);
        }
        box(sw * 0.52, L * 0.23, 10, 0, -L * 0.95, v.roof + 4 + bl, 0x43474c);
        for (let i = -3; i <= 3; i++)
          box(sw * 0.44, 6, 3, 0, -L * 0.95 + i * 13, v.roof + 10 + bl, dark);
        box(sw * 0.62, 4, 25, 0, front, v.roof * 0.58 + bl, dark);
        for (let j = 0; j < 8; j++)
          box(11, 5, 6, j * 16 - 56, front, v.roof * 0.58 + bl, 0xffae38);
        if (!v.chassis || v.chassis.mode === "Independent")
          for (const side of [-1, 1])
            box(
              2,
              L * 0.9,
              12,
              side * (sw / 2 - 1),
              -L * 0.5,
              v.roof * 0.56 + bl,
              0xefe3c4,
            );
      }
      if (!bus)
        for (const side of [-1, 1]) {
          const sideAt = (y: number) =>
            side * envelopeAt(fitted, y, sw / 2).width * 0.998;
          const post = defender ? -L * 0.08 : front * 0.4;
          const belt = (defender ? 0.61 : 0.54) * v.roof;
          box(18, 6, 10, sideAt(post) + side * 5, post, belt + 4 + bl, dark);
          for (const pos of [post - L * 0.19, -L * 0.52]) {
            box(3, 13, 3, sideAt(pos), pos, belt - 9 + bl, carbon);
            box(
              1,
              1,
              belt - v.sill - 5,
              sideAt(pos - 12),
              pos - 12,
              (belt + v.sill) / 2 + bl,
              0x454b51,
            );
          }
          if (!defender && (!v.chassis || v.chassis.mode === "Independent"))
            box(
              2,
              L * 0.65,
              3,
              sideAt(-L * 0.67),
              -L * 0.67,
              belt - 6 + bl,
              steel,
            );
        }
      if (defender) {
        const spare = cyl(R, 22, 0, rear - 10, 108 + bl, dark);
        spare.rotation.x = 0;
        const hub = cyl(R * 0.55, 24, 0, rear - 11, 108 + bl, carbon);
        hub.rotation.x = 0;
        for (const side of [-1, 1])
          box(
            6,
            L * 0.9,
            5,
            side * sw * 0.35,
            -L * 0.47,
            v.roof + 1 + bl,
            carbon,
          );
      }
    } else {
      const waist = Math.max(R + v.arch + 7, v.sill + 12);
      const faceH = waist - 8;
      const mid = (-L * v.cabin) / 100;
      for (const sign of [-1, 1]) {
        const sideAt = (y: number) =>
          sign * envelopeAt(fitted, y, sw / 2).width;
        const f = sideAt(mid + L * 0.225);
        // Trim, mirrors, handles and spoiler stay separate from the printable shell.
        if (L > 2 * v.arch + 6) {
          const n = v.chassis && v.chassis.mode !== "Independent" ? 32 : 1;
          const dy = (L - 2 * v.arch - 2) / n;
          for (let j = 0; j < n; j++) {
            const y = -L + v.arch + 1 + j * dy,
              x0 = sideAt(y),
              x1 = sideAt(y + dy);
            box(
              4,
              Math.hypot(dy, x1 - x0),
              4,
              (x0 + x1) / 2 - sign,
              y + dy / 2,
              v.sill + 1 + bl,
              dark,
            ).rotation.z = -Math.atan2(x1 - x0, dy);
          }
          box(1.4, 14, 2, sideAt(mid - 6), mid - 6, waist - 6 + bl, dark);
          box(15, 3, 3, f, mid + L * 0.225, waist + bl, dark);
          box(9, 10, 5, f + sign * 8, mid + L * 0.225, waist + 2 + bl, v.paint);
        }
        box(3, 9, 12, sign * sw * 0.28, rear + 16, waist + 7 + bl, dark);
        box(2, 14, 6, sign * sw * 0.45, rear + 16, waist + 15 + bl, dark);
      }
      box(sw * 0.9, 12, 2.5, 0, rear + 16, waist + 14 + bl, dark);
      for (let j = 0; j < 4; j++)
        box(sw * 0.26, 2, 0.9, 0, 4 + j * 4, waist + 4 + bl, carbon);
      for (const y of [front + 0.6, rear - 0.6]) {
        const lights = y > 0 ? 0xd9f3ff : 0xe83137;
        for (const sign of [-1, 1]) {
          box(sw * 0.235, 2.2, 9, sign * sw * 0.31, y, faceH - 10 + bl, dark);
          box(sw * 0.2, 3, 4, sign * sw * 0.31, y, faceH - 9 + bl, lights);
          box(sw * 0.12, 2, 7, sign * sw * 0.35, y, v.sill + 14 + bl, dark);
        }
        box(sw * 0.32, 1.5, 8, 0, y, faceH - 10 + bl, 0x111a20);
        box(sw * 0.53, 1.5, 17, 0, y, v.sill + 15 + bl, 0x111a20);
        for (let j = 0; j < 4; j++)
          box(sw * 0.51, 2, 1, 0, y, v.sill + 9 + 4 * j + bl, carbon);
        box(sw * 0.9, 3, 2.5, 0, y, v.sill + 2 + bl, dark);
      }
    }
  }
  const nodes = new Map<string, T.Group>();
  for (const instance of lab.workshop.placements) {
    const node = new T.Group();
    nodes.set(instance.id, node);
    const parent = instance.parent ? nodes.get(instance.parent) : null;
    (parent ?? car).add(node);
    tag = instance.id;
    const spec = definition(lab, instance.part);
    positionPart(node, instance, spec, parent ? 0 : e);
    try {
      const placed = part(geometry(spec), spec.color, 0, 0, 0, node);
      if (!templates[instance.part]) placed.scale.setScalar(1 / unit);
    } catch {
      box(5, 5, 5, 0, 0, 0, 0xe44741, node).userData.invalid = true;
    }
  }
  car.updateMatrixWorld();
  const hidden = new Set(hide),
    highlighted = new Set(focus ? [focus] : []);
  for (const p of lab.workshop.placements)
    if (p.parent && highlighted.has(p.parent)) highlighted.add(p.id);
  for (const p of lab.workshop.placements)
    if (p.parent && hidden.has(p.parent)) hidden.add(p.id);
  car.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return;
    const key = obj.userData.part,
      instance = lab.workshop.placements.find((p) => p.id === key);
    const style = lab.workshop.library[instance?.part ?? key];
    obj.userData.highlighted =
      highlighted.has(key) || (!focus && key === "import-" + selected);
    if (hidden.has(key) || (solo && !highlighted.has(key))) obj.visible = false;
    if (wheelsOff && key === "tyre") obj.visible = false;
    if (axleView && obj !== deckMesh) {
      obj.geometry.computeBoundingBox();
      const y = obj.localToWorld(
        obj.geometry.boundingBox.getCenter(new T.Vector3()),
      ).y;
      const rearDrive = ["motor", "output", "pinion", "spur"].includes(key);
      if (
        rearDrive
          ? axleView === "F"
          : axleView === "F"
            ? y < -L * 0.35
            : y > -L * 0.65
      )
        obj.visible = false;
      if (key === "battery" || key === "shell") obj.visible = false;
    }
    for (const m of [obj.material].flat()) {
      if (
        style &&
        !obj.userData.harness &&
        !shafts.includes(obj.parent as T.Group)
      ) {
        // Leave glass, trim and chassis electronics separate from the skin
        // and deck. All linked part placements share their source finish.
        const surface =
          key === "shell"
            ? Array.isArray(obj.material) && m === obj.material[0]
            : key === "deck"
              ? obj === deckMesh
              : !primaryParts.has(key) || obj.geometry.userData.primary;
        if (surface) {
          if (key !== "shell") m.color.set(style.color);
          applySurface(obj, m, style, maps);
        }
      }
      if (key === "shell" && !obj.userData.support) m.opacity *= opacity;
      if (obj.userData.invalid) m.color.set(0xe44741);
      if (highlighted.has(key)) {
        m.emissive.set(0xff802e);
        m.emissiveIntensity = 0.5;
      } else if (ghost && focus) m.opacity *= 0.13;
      if (showHits && obj.userData.wheelContact) {
        m.color.set(0xff503e);
        m.emissive.set(0xc1261b);
        m.emissiveIntensity = 0.6;
      }
      if (obj.userData.ghostWheel) m.opacity *= 0.2;
      if (m.opacity < 1) {
        m.transparent = true;
        m.depthWrite = false;
      }
    }
  });
  car.scale.setScalar(unit);
  const advanceDrive =
    animateDrive && hardware && driveInfo.valid
      ? (motorRadians: number) => {
          for (const rotor of rotors) {
            // The bottom of a forward-rolling tyre moves toward the rear.
            rotor.rotation.x -= motorRadians / driveInfo.ratio;
          }
          for (const shaft of shafts)
            shaft.rotateY(motorRadians * shaftDirection);
          for (const gear of gears) gear.mesh.rotateZ(motorRadians * gear.rate);
        }
      : undefined;
  return { car, inspections, advanceDrive };
}
function release(obj: T.Object3D) {
  obj.traverse((m) => {
    if (m instanceof T.Mesh || m instanceof T.Line) {
      if (!m.geometry.userData.imported) m.geometry.dispose();
      for (const mat of [m.material].flat()) mat.dispose();
    }
  });
}
type CameraView = "Orbit" | "Top" | "Side" | "Front";
export function CarScene(options: SceneOptions) {
  const latest = useRef(options);
  latest.current = options;
  const bounds = useRef<T.Box3 | null>(null);
  const mount = useRef<HTMLDivElement>(null);
  const motorAngle = useRef(0);
  const advanceDrive = useRef<((motorRadians: number) => void) | undefined>(
    undefined,
  );
  // Keep imported vertex buffers across slider changes and steering updates.
  const meshes = useRef(new Map<string, T.BufferGeometry>());
  const [checks, setChecks] = useState<WheelInspection[]>([]);
  const [showHits, highlight] = useState(false);
  const hasContact = checks.some((c) => c.contacts.length > 0);
  const [warning, warn] = useState("");
  useLayoutEffect(() => {
    const cache = meshes.current;
    return () => {
      for (const geo of cache.values()) geo.dispose();
      cache.clear();
    };
  }, []);
  useLayoutEffect(() => {
    const parts = options.lab.v.parts,
      cache = meshes.current;
    for (const [key, geo] of cache)
      if (!parts.some((p) => p.stl === key)) {
        geo.dispose();
        cache.delete(key);
      }
    const failed = [];
    for (const p of parts) {
      if (cache.has(p.stl)) continue;
      try {
        const geo = imported(p);
        geo.userData.imported = true;
        cache.set(p.stl, geo);
      } catch {
        failed.push(p.name);
      }
    }
    warn(failed.length ? "Unreadable STL · " + failed.join(", ") : "");
  }, [options.lab.v.parts]);
  const setup = useRef<{
    scene: T.Scene;
    render: () => void;
    studio: (enabled: boolean) => void;
    surfaces: SurfaceMaps;
    png: () => void;
    reset: (v: CameraView) => void;
  } | null>(null);
  const [view, setView] = useState<CameraView>("Orbit");
  const [cutaway, setCutaway] = useState(true);
  const [studio, setStudio] = useState(false);
  const [rulers, setRulers] = useState(true);
  const rulerRef = useRef<RulerHandle>(null);
  const rulerTarget = !studio && rulers ? options.measure : undefined;
  const measured = useRef<ReturnType<typeof measure> | null>(null);
  const [fallback, setFallback] = useState(false);
  const { wheelbase: L, overhang, bodyW, roof } = options.lab.v;
  const rearExtra = tail(options.lab.v) - overhang;
  const size = useRef({ L, overhang, bodyW, roof, rearExtra });
  size.current = { L, overhang, bodyW, roof, rearExtra };
  useLayoutEffect(() => {
    const container = mount.current!,
      scene = new T.Scene();
    const camera = new T.PerspectiveCamera(35, 1, 1, 10000);
    camera.up.set(0, 0, 1);
    let renderer: T.WebGLRenderer | SVGRenderer;
    try {
      renderer = new T.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    } catch {
      renderer = new SVGRenderer();
      setFallback(true);
    }
    container.appendChild(renderer.domElement);
    const orbit = new OrbitControls(camera, renderer.domElement);
    const render = () => {
      renderer.render(scene, camera);
      rulerRef.current?.draw(camera, measured.current?.() ?? null);
    };
    orbit.addEventListener("change", render);
    const pointer = new T.Vector2();
    const down = (ev: PointerEvent) => pointer.set(ev.clientX, ev.clientY);
    const up = (ev: PointerEvent) => {
      const { pick } = latest.current;
      if (
        !pick ||
        ev.button !== 0 ||
        pointer.distanceTo(new T.Vector2(ev.clientX, ev.clientY)) > 4
      )
        return;
      const rect = container.getBoundingClientRect();
      const ray = new T.Raycaster();
      ray.setFromCamera(
        new T.Vector2(
          ((ev.clientX - rect.left) * 2) / rect.width - 1,
          1 - ((ev.clientY - rect.top) * 2) / rect.height,
        ),
        camera,
      );
      const hit = ray
        .intersectObjects(scene.children, true)
        .find((h) => h.object.visible && h.object.userData.part);
      if (hit) pick(hit.object.userData.part);
    };
    container.addEventListener("pointerdown", down);
    container.addEventListener("pointerup", up);
    const hemi = new T.HemisphereLight(0xffffff, 0xa3bace, 1.65);
    hemi.position.set(0, 0, 1);
    scene.add(hemi);
    const sun = new T.DirectionalLight(0xfff0dc, 2.3);
    sun.position.set(100, 200, 420);
    scene.add(sun);
    const fill = new T.DirectionalLight(0xb7defc, 1.8);
    fill.position.set(-300, -120, 200);
    scene.add(fill);
    const grid = new T.GridHelper(1000, 40, 0x465766, 0x25323c);
    grid.rotation.x = Math.PI / 2;
    scene.add(grid);
    let preset: CameraView = "Orbit";
    let fitDistance = 0;
    function reset(v: CameraView, resizing = false) {
      preset = v;
      const { L, overhang, bodyW, roof, rearExtra } = size.current;
      const scale = hardwareScale(latest.current.lab.v);
      const axle = latest.current.axleView;
      const target = new T.Vector3(
        0,
        axle ? (axle === "F" ? 0 : -L) : -(L + rearExtra) / 2,
        axle
          ? axle === "R"
            ? Math.max(
                30 * scale,
                drive(latest.current.lab.v, latest.current.lab.g, 0).motor[2] *
                  0.6,
              )
            : 30 * scale
          : roof * 0.42,
      );
      const length = L + 2 * overhang + rearExtra;
      const span =
        v === "Top"
          ? Math.max(length, bodyW / camera.aspect)
          : v === "Side"
            ? Math.max(roof, length / camera.aspect)
            : v === "Front"
              ? Math.max(roof, bodyW / camera.aspect)
              : Math.max(length, bodyW, roof * 2);
      let distance =
        v === "Orbit"
          ? (span * 1.84) / Math.min(1, camera.aspect * 0.95)
          : span * 1.97 +
            (v === "Front" ? length : v === "Top" ? roof : bodyW) * 0.5;
      if (latest.current.measure === "Shell") distance *= 1.09;
      if (axle)
        distance =
          (Math.max(
            220 * scale,
            latest.current.lab.g.pivot * 2 + 75 * scale,
            latest.current.lab.v.track + 60 * scale,
          ) *
            1.9) /
          Math.min(1.28, camera.aspect);
      if (bounds.current) {
        const b = bounds.current;
        b.getCenter(target);
        distance = Math.max(
          12,
          (b.getBoundingSphere(new T.Sphere()).radius * 4.35) /
            Math.min(1, camera.aspect),
        );
      }
      const { hubView, lab } = latest.current;
      const side = hubView?.[1] === "R" ? 1 : -1;
      if (hubView) {
        target.x =
          side * (axle === "F" ? lab.g.pivot : lab.v.track / 2 - 8 * scale);
        target.z = lab.g.diameter / 2;
        distance =
          Math.max(96 * scale, lab.g.diameter * 2) / Math.min(1, camera.aspect);
      }
      const direction = {
        Orbit: hubView
          ? [side * 0.95, 1, 0.46]
          : axle === "R"
            ? [lab.v.mount === "left" ? -0.56 : 0.56, -1, 0.68]
            : [-0.86, 0.8, 0.98],
        Top: [0, -0.0001, 1],
        Side: [side, 0, 0],
        Front: [0, 1, 0],
      }[v];
      if (resizing && fitDistance) {
        // Preserve pan, orbit angle and zoom relative to the fitted view.
        camera.position
          .sub(orbit.target)
          .multiplyScalar(distance / fitDistance)
          .add(orbit.target);
      } else {
        camera.position
          .copy(target)
          .add(
            new T.Vector3(...direction).normalize().multiplyScalar(distance),
          );
        orbit.target.copy(target);
      }
      fitDistance = distance;
      orbit.update();
      render();
    }
    const resize = () => {
      const w = container.clientWidth,
        h = container.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (
        renderer instanceof T.WebGLRenderer &&
        renderer.getPixelRatio() !== Math.min(devicePixelRatio, 2)
      )
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.setSize(w, h);
      reset(preset, true);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();
    const surfaces = new SurfaceMaps(render, () =>
      warn("Unable to load the texture image. Replace it in Parts Designer."),
    );
    let environment: T.WebGLCubeRenderTarget | undefined;
    function lightStudio(enabled: boolean) {
      if (enabled && !environment && renderer instanceof T.WebGLRenderer) {
        const room = new RoomEnvironment();
        const generator = new T.PMREMGenerator(renderer);
        environment = generator.fromScene(room, 0.04, 0.1, 100, { size: 128 });
        generator.dispose();
        room.dispose();
      }
      grid.visible = !enabled;
      scene.background = enabled ? new T.Color(0x222c38) : null;
      scene.environment = enabled && environment ? environment.texture : null;
      scene.environmentIntensity = 0.75;
      hemi.intensity = enabled ? 0.72 : 1.65;
      sun.intensity = enabled ? 1.9 : 2.3;
      fill.intensity = enabled ? 1.05 : 1.8;
    }
    function png() {
      if (!(renderer instanceof T.WebGLRenderer)) return;
      const title = latest.current.preview?.name ?? "RC assembly";
      const prior = renderer.getPixelRatio();
      renderer.setPixelRatio(
        Math.min(
          3,
          2400 / Math.max(container.clientWidth, container.clientHeight, 1),
        ),
      );
      render();
      renderer.domElement.toBlob((blob) => {
        if (blob) download(title + ".png", blob, "image/png");
      });
      renderer.setPixelRatio(prior);
      render();
    }
    setup.current = {
      scene,
      render,
      reset,
      studio: lightStudio,
      surfaces,
      png,
    };
    return () => {
      container.removeEventListener("pointerdown", down);
      container.removeEventListener("pointerup", up);
      observer.disconnect();
      orbit.dispose();
      surfaces.dispose();
      environment?.dispose();
      release(grid);
      if (renderer instanceof T.WebGLRenderer) renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);
  useLayoutEffect(() => {
    setup.current?.reset(view);
  }, [L, overhang, bodyW, rearExtra]);
  useLayoutEffect(() => {
    const { scene, render, surfaces } = setup.current!;
    setup.current!.studio(studio);
    const obj = new T.Group();
    const prior = bounds.current;
    bounds.current = null;
    if (options.preview) {
      try {
        const item = options.preview;
        const geo = geometry(item, options.deckPiece);
        geo.computeBoundingBox();
        const offset = geo.boundingBox!.getCenter(new T.Vector3());
        const floor = geo.boundingBox!.min.z;
        const material = new T.MeshStandardMaterial({
          color: item.color,
          side: T.DoubleSide,
        });
        const m = new T.Mesh(geo, material);
        applySurface(m, material, item, surfaces);
        m.geometry.translate(-offset.x, -offset.y, -floor);
        obj.add(m);
        bounds.current = new T.Box3().setFromObject(m);
        if (options.dimensioned && !studio) {
          obj.add(
            new T.LineSegments(
              new T.EdgesGeometry(m.geometry, 30),
              new T.LineBasicMaterial({
                color: 0x101821,
                transparent: true,
                opacity: 0.5,
              }),
            ),
          );
          obj.add(new T.Box3Helper(bounds.current, 0x6adfb8));
        }
      } catch {
        /* Invalid dimensions are described in the editor. */
      }
    } else {
      const {
        car,
        inspections,
        advanceDrive: advance,
      } = buildCar({ ...options, cutaway }, meshes.current, showHits, surfaces);
      advanceDrive.current = advance;
      advance?.(motorAngle.current);
      obj.add(car);
      setChecks(inspections);
      if (options.solo && options.focus) {
        const box = new T.Box3();
        obj.updateMatrixWorld();
        obj.traverseVisible((m) => {
          if (m instanceof T.Mesh) box.expandByObject(m);
        });
        if (!box.isEmpty()) bounds.current = box;
      }
    }
    surfaces.prune();
    scene.add(obj);
    measured.current = rulerTarget ? measure(obj, rulerTarget) : null;
    if (
      options.solo ||
      (options.preview &&
        (!prior || !bounds.current || !prior.equals(bounds.current)))
    )
      setup.current!.reset(view);
    else render();
    return () => {
      measured.current = null;
      advanceDrive.current = undefined;
      scene.remove(obj);
      release(obj);
    };
  }, [
    studio,
    cutaway,
    showHits,
    options.lab.g,
    options.lab.v,
    options.lab.command,
    options.lab.rows,
    options.body,
    options.explode,
    options.opacity,
    options.hardware,
    options.animateDrive,
    options.wiring,
    options.mounts,
    options.lift,
    options.selected,
    options.lab.workshop,
    options.lab.travel,
    options.focus,
    options.hide,
    options.solo,
    options.ghost,
    options.axleView,
    options.wheelsOff,
    options.preview,
    options.deckPiece,
    options.dimensioned,
    rulerTarget,
  ]);
  useEffect(() => {
    const throttle = options.lab.throttle;
    if (
      !options.animateDrive ||
      !options.hardware ||
      !throttle ||
      !advanceDrive.current
    )
      return;
    // Slow each shaft by the same factor so the gear motions are readable.
    const radiansPerSecond = (4 * Math.PI * throttle) / 100;
    let last = performance.now();
    let frame = requestAnimationFrame(tick);
    function tick(now: number) {
      const elapsed = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (advanceDrive.current) {
        const rotation = elapsed * radiansPerSecond;
        motorAngle.current += rotation;
        advanceDrive.current(rotation);
        setup.current?.render();
      }
      frame = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(frame);
  }, [
    options.animateDrive,
    options.hardware,
    options.lab.throttle,
    options.lab.v,
    options.lab.g,
    options.lab.workshop,
  ]);
  useLayoutEffect(() => {
    setup.current?.reset(view);
  }, [
    options.axleView,
    options.hubView,
    options.solo,
    options.preview?.template,
  ]);
  return (
    <>
      <div className="sceneTools">
        {(["Orbit", "Top", "Side", "Front"] as CameraView[]).map((a) => (
          <button
            key={a}
            aria-pressed={view === a}
            onClick={() => {
              setView(a);
              setup.current?.reset(a);
            }}
          >
            {a}
          </button>
        ))}
        <button
          aria-label="Reset camera"
          onClick={() => setup.current?.reset(view)}
        >
          <Scan />
        </button>
        {options.measure && !studio && (
          <button
            aria-pressed={rulers}
            title="Length (Y), width (X) and height (Z) in mm"
            onClick={() => setRulers(!rulers)}
          >
            Rulers
          </button>
        )}
        {options.animateDrive && options.hardware && (
          <button aria-pressed={cutaway} onClick={() => setCutaway(!cutaway)}>
            Motor cutaway
          </button>
        )}
        {!fallback && (
          <>
            <button aria-pressed={studio} onClick={() => setStudio((s) => !s)}>
              Studio
            </button>
            {studio && (
              <button
                aria-label="Save render PNG"
                onClick={() => setup.current?.png()}
              >
                PNG
              </button>
            )}
          </>
        )}
      </div>
      <div className="sceneViewport">
        <div className="scene" ref={mount} />
        {rulerTarget && <Rulers ref={rulerRef} target={rulerTarget} />}
        {!studio && (
          <div className="sceneHint">
            <Move3D /> Drag to orbit · Scroll to zoom · Right drag to pan{" "}
            {fallback ? " · SVG preview · textures require WebGL" : ""}
          </div>
        )}
      </div>
      {warning && (
        <p role="alert" className="errorBox">
          {warning}
        </p>
      )}
      {!options.preview && checks.length > 0 && (
        <section className="wheelCheck" aria-label="Front wheel interference">
          <div>
            <strong>
              {hasContact
                ? "Wheel contact detected"
                : checks.some((c) => c.problem)
                  ? "Wheel check incomplete"
                  : "No wheel contact found in this pose"}
            </strong>
            {(hasContact || showHits) && (
              <button
                aria-pressed={showHits}
                onClick={() => highlight(!showHits)}
              >
                {showHits ? "Normal view" : "Show clashes"}
              </button>
            )}
          </div>
          {checks.map((c) => (
            <div
              key={c.corner}
              className={c.contacts.length || c.problem ? "contact" : ""}
            >
              <b>
                {c.corner} {c.problem ? "" : c.angle.toFixed(1) + "°"}
              </b>
              <span>
                {c.problem ||
                  c.contacts
                    .map((hit) => hit.part + " (" + hit.zones.join(", ") + ")")
                    .join(" · ") ||
                  "No contact found"}
              </span>
            </div>
          ))}
          <small>
            Checks{" "}
            {options.lab.workshop.suspension === false
              ? "fixed brackets"
              : "wishbones, dampers"}{" "}
            and steering links against the rim, tyre and rotating spoke path,
            even with wheels hidden.
          </small>
        </section>
      )}
    </>
  );
}
