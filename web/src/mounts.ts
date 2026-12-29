import { contour, rangeAt, contains, rect } from "./outline";
import * as T from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import { skin } from "./skin";
import { cad } from "./mountCad";
import { harness } from "./kiosk";
import { referenceLab } from "./scaling";
import {
  deckPose,
  drive,
  hardwareScale,
  rad,
  type Vehicle,
  type LabProps,
} from "./vehicle";
import type { Layout } from "./model";

export const methods = {
  none: "None",
  clips: "Posts + body clips",
  magnets: "Beams + magnets",
  velcro: "Pads + Velcro",
};
export const ends = ["front", "rear"] as const;
type End = (typeof ends)[number];
type Piece = {
  name: string;
  geo: T.BufferGeometry;
  color: number;
  moving: boolean;
  print: boolean;
};
export type Kit = {
  pieces: Piece[];
  stock: string[];
  warnings: string[];
  heights: string[];
};
const both = [-1, 1];
const location = (v: Vehicle, end: End) => ({
  x: v[`${end}Span`] / 2,
  y: (-v.wheelbase * v[`${end}Station`]) / 100,
});
export function shell(g: Layout, v: Vehicle) {
  const raw = skin(g, v);
  const clips = ends.filter((e) => v[`${e}Mount`] === "clips");
  if (!clips.length) return raw;
  try {
    return cad(({ fromSkin, cylinder, cut, geometry }) => {
      const tools = clips.flatMap((e) => {
        const { x, y } = location(v, e);
        return both.map((sign) =>
          cylinder(v.postD + 2 * v.mountPlay, v.roof * 2, sign * x, y),
        );
      });
      return geometry(cut(fromSkin(raw), ...tools), raw);
    });
  } finally {
    raw.dispose();
  }
}

// Read the underside of the actual triangulated roof from below. Restrict
// the search to the station so a curved roof can be sampled for each shoe.
function underside(raw: T.BufferGeometry, y: number, depth: number) {
  const pos = raw.attributes.position,
    ix = raw.index!;
  const point = (i: number) =>
    new T.Vector3().fromBufferAttribute(pos, ix.getX(i));
  const faces: T.Triangle[] = [];
  for (let i = 0; i < ix.count; i += 3) {
    const a = point(i),
      b = point(i + 1),
      c = point(i + 2);
    if (
      Math.min(a.y, b.y, c.y) <= y + depth &&
      Math.max(a.y, b.y, c.y) >= y - depth
    )
      faces.push(new T.Triangle(a, b, c));
  }
  const ray = new T.Ray(new T.Vector3(), new T.Vector3(0, 0, 1)),
    hit = new T.Vector3();
  return (x: number, dy = 0) => {
    ray.origin.set(x, y + dy, -1);
    let low = Infinity;
    for (const { a, b, c } of faces)
      if (ray.intersectTriangle(a, b, c, false, hit))
        low = Math.min(low, hit.z);
    if (!Number.isFinite(low))
      throw Error("Outside shell or inside camera opening");
    return low;
  };
}

function station(
  kit: Kit,
  lab: LabProps,
  end: End,
  raw: T.BufferGeometry,
  unit: number,
) {
  const { v } = lab,
    method = v[`${end}Mount`];
  if (method === "none") return;
  const { x, y } = location(v, end),
    b = v.beamSize,
    path = contour(v),
    span = rangeAt(path, y),
    rail = v.chassis ? Math.min(-span[0], span[1]) - b / 2 - 1 : v.deck / 2 - 4,
    pose = deckPose(v),
    foot = pose.at(
      y,
      v.thickness +
        (v.chassis?.build === "Double deck"
          ? v.chassis.height + v.thickness
          : v.chassis
            ? 0
            : 5),
    );
  const vel = method === "velcro",
    clip = method === "clips",
    mag = method === "magnets";
  const play = v.mountPlay,
    cap = v.capH,
    D = v.magnetD,
    H = v.magnetH;
  const w = vel ? v.padW : clip ? v.postD + 5 : D + 8 + 2 * play,
    l = vel ? v.padL : w;
  const tilt = vel ? v.padTilt : 0,
    tan = Math.tan(tilt * rad),
    seat = vel ? v.padSeat : 0;
  const mate = mag ? (v.magnetTarget === "steel" ? H * 0.5 : H) : 0;
  const prefix = end === "front" ? "Front" : "Rear";
  function need(ok: boolean, why: string) {
    if (!ok) throw Error(why);
  }
  need(
    y + l / 2 < -40 && y - l / 2 > -v.wheelbase + 40,
    "Move onto the deck side rails",
  );
  if (v.chassis)
    need(
      both.every((s) => contains(path, rect(s * rail, y, b, b))),
      "Move bridge feet onto solid deck material",
    );
  need(x > w / 2 + 2 && x + w / 2 + 2 < rail, "Check spacing and head width");
  need(
    !clip ||
      (v.clipBore < v.postD * 0.65 &&
        v.clipPitch > v.clipBore + 0.4 &&
        play < 2),
    "Check clip bore, pitch and post diameter",
  );
  need(
    !vel || (seat < v.padH && seat < 2.4 && v.padW > v.postD),
    "Reduce recess or widen pad",
  );
  const roof = underside(raw, y, Math.max(l, b) / 2 + 2);
  let bottom = Infinity,
    edge = Infinity;
  for (let i = 0; i <= 4; i++)
    for (let j = 0; j <= 4; j++) {
      const dy = (j / 4 - 0.5) * l;
      bottom = Math.min(bottom, roof(x + (i / 4 - 0.5) * w, dy) - dy * tan);
      edge = Math.min(edge, roof(((rail + b / 2) * i) / 4, (j / 4 - 0.5) * b));
    }
  const shoeZ = bottom - 1.7 - mate - (mag ? cap : 0);
  const gap = vel ? v.padH : 0;
  const headZ = shoeZ - gap;
  const thick = vel ? 3 : mag ? H + cap + 2 : 2;
  const beamZ =
    Math.min(edge - 2, headZ - thick - 5 - (Math.abs(tan) * l) / 2) -
    v[`${end}Drop`];
  need(
    beamZ <= edge &&
      beamZ > foot + b + (Math.abs(pose.slope) * b) / 2 &&
      beamZ < headZ - thick - (Math.abs(tan) * l) / 2,
    "Insufficient space for beam or post",
  );
  kit.heights.push(
    prefix +
      " beam · " +
      ((beamZ - foot) * unit).toFixed(1) +
      (v.chassis ? " mm above deck" : " mm above rails"),
  );
  const mm = (n: number) => +(n * unit).toFixed(2);
  kit.stock.push(
    prefix +
      " · 2 × " +
      (clip
        ? `tethered clips, Ø${mm(v.clipBore)} mm bore`
        : mag
          ? `${v.magnetShape} magnets ${mm(D)} × ${mm(H)} mm + 2 × ${v.magnetTarget} targets ${mm(D)} × ${mm(mate)} mm`
          : `hook-and-loop pairs ${mm(w)} × ${mm(l)} × ${mm(gap)} mm`),
  );
  cad(({ box, cylinder, shift, rotate, union, cut, geometry, shoe }) => {
    function add(
      name: string,
      geo: T.BufferGeometry,
      color: number,
      moving = false,
      print = true,
    ) {
      kit.pieces.push({ name: prefix + " " + name, geo, color, moving, print });
    }
    const bridge = geometry(
      union(
        box(2 * rail + b, b, b, 0, y, beamZ - b),
        ...both.map((s) => box(b, b, beamZ - foot, s * rail, y, foot)),
      ),
    );
    // Machine the two soles to the rail angle after union. This keeps
    // the roof beam horizontal and avoids slivers at coplanar seams.
    if (pose.slope) {
      const points = bridge.attributes.position;
      for (let i = 0; i < points.count; i++)
        if (points.getZ(i) === Math.fround(foot))
          points.setZ(i, foot + (points.getY(i) - y) * pose.slope);
      bridge.computeVertexNormals();
    }
    add("bridge", bridge, 0x506277);
    for (const side of both) {
      const cx = side * x,
        label = side < 0 ? "left " : "right ";
      const disc = (d: number, h: number, z: number) =>
        v.magnetShape === "square"
          ? box(d, d, h, 0, 0, z)
          : cylinder(d, h, 0, 0, z);
      const place = (s: Parameters<typeof shift>[0], z: number) =>
        geometry(shift(s, cx, y, z));
      const holeD = v.postD + 2 * play,
        post = v.postD;
      let backing = shoe(w, l, (dx, dy) => roof(cx + dx, dy) - shoeZ, tan);
      if (clip) backing = cut(backing, cylinder(holeD, v.roof, 0, 0, -1));
      const lid = D + 2 * play + 2;
      // A wider cover sits on an annular shoulder. The two guide pins
      // engage the shell shoe outside the insert and cover recesses.
      const pins = (d: number, z: number, h: number) =>
        both.map((s) =>
          cylinder(d, h, s * (w / 2 - 1.25), s * (w / 2 - 1.25), z),
        );
      if (mag)
        backing = cut(
          backing,
          disc(D + 2 * play, mate + cap + 1, -1),
          disc(lid + play, cap + 1, -1),
          ...pins(1.3 + play, -1, 2.5),
        );
      add(label + "shell shoe", place(backing, shoeZ), 0x718297, true);
      if (clip) {
        const pinZ = roof(cx) + v.wall + v.clipBore / 2 + play;
        const endZ = pinZ + v.clipPitch + v.clipBore + 1;
        const bores = [pinZ, pinZ + v.clipPitch].map((h) =>
          shift(
            rotate(cylinder(v.clipBore, post + 4), 90),
            0,
            post / 2 + 2,
            h - beamZ,
          ),
        );
        const shaft = cut(
          union(
            cylinder(post, endZ - beamZ),
            cylinder(post + 3, 2, 0, 0, shoeZ - beamZ - 2),
          ),
          ...bores,
        );
        add(label + "post", place(shaft, beamZ), 0x37495b);
        const path = [
          [0, 5],
          [0, -6],
          [2, -8],
          [4, -6],
          [3, -2],
          [4, 1],
          [3, 4],
        ].map(([dx, dy]) => new T.Vector3(cx + dx, y + dy, pinZ));
        add(
          label + "body clip",
          new T.TubeGeometry(
            new T.CatmullRomCurve3(path),
            32,
            v.clipBore * 0.39,
            8,
          ),
          0xe8b353,
          true,
          false,
        );
        continue;
      }
      let head = box(
        w + (vel ? 4 : 0),
        l + (vel ? 4 : 0),
        thick + seat,
        0,
        0,
        -thick,
      );
      if (vel) {
        // Raised side guides locate the removable upper shoe in shear.
        head = union(
          head,
          ...both.map((s) =>
            box(1.4, l + 4, gap + 1.5, s * (w / 2 + 1.25), 0, -0.5),
          ),
        );
        head = cut(head, box(w + 2 * play, l + 2 * play, 10));
        add(
          label + "hook and loop",
          place(rotate(box(w, l, gap), tilt), headZ),
          0xd5a164,
          false,
          false,
        );
      } else {
        head = union(
          cut(
            head,
            disc(D + 2 * play, H + cap + 1, -H - cap),
            disc(lid + play, cap + 1, -cap),
          ),
          ...pins(1.3, -1, 2.2),
        );
        for (const upper of [false, true]) {
          const depth = upper ? mate : H;
          add(
            label + (upper ? "target" : "magnet"),
            place(disc(D, depth, upper ? cap : -cap - depth), headZ),
            0xa7c0d5,
            upper,
            false,
          );
          add(
            label + (upper ? "upper retainer" : "lower retainer"),
            place(disc(lid, cap, upper ? 0 : -cap), headZ),
            0xe8ae50,
            upper,
          );
        }
      }
      const stem = cylinder(
        post,
        headZ - beamZ - thick + 1.3,
        0,
        0,
        beamZ - headZ,
      );
      add(
        label + (vel ? "guided pad" : "magnet cup"),
        place(union(stem, rotate(head, tilt)), headZ),
        0x348c92,
      );
    }
  });
}

function inspect(kit: Kit, lab: LabProps) {
  const { g, v, workshop } = lab,
    pose = deckPose(v);
  const obstacles: { name: string; box: T.Box3 }[] = [];
  function block(
    name: string,
    x: number,
    y: number,
    w: number,
    l: number,
    h: number,
    base?: number,
  ) {
    const mounted = base === undefined;
    const centre = mounted
      ? pose.point(y, v.clearance + v.thickness + h / 2)
      : { y, z: base + h / 2 };
    const sin = mounted ? Math.abs(pose.sin) : 0,
      cos = mounted ? pose.cos : 1;
    obstacles.push({
      name,
      box: new T.Box3().setFromCenterAndSize(
        new T.Vector3(x, centre.y, centre.z),
        new T.Vector3(w, l * cos + h * sin, h * cos + l * sin),
      ),
    });
  }
  block("battery", v.packX, v.packY, v.packW + 1, v.packL, v.packH + 1);
  block(
    "steering",
    v.servoX + v.servoW / 4,
    v.servoY,
    v.servoW + 8,
    v.servoD,
    v.servoH + 6,
  );
  block("rack", 0, g.rackY, 2 * (g.rack + Math.max(-g.low, g.high)), 10, 60);
  if (v.kiosk) {
    block("ESC", v.escX, v.escY, v.escW, v.escL, v.escH);
    block("OpenIPC", v.vtxX, v.vtxY, v.vtxW, v.vtxL, v.vtxH);
    block(
      "camera",
      0,
      (-v.wheelbase * v.cabin) / 100,
      v.cameraSize,
      v.cameraSize,
      v.cameraSize + 4,
      v.roof,
    );
  } else block("ESC", v.deck / 2 - 14, -v.wheelbase * 0.48, 24, 34, 19);
  const driveInfo = drive(v, g, 0, workshop),
    [w, l, h] = driveInfo.envelope;
  for (const {
    motor: [x, y, mz],
  } of driveInfo.motors)
    block("motor", x, y, w * 2, l * 2, h * 2, mz - h);
  const wires = harness(lab).map((a) => ({
    ...a,
    pts: a.curve.getPoints(120),
  }));
  const seen = new Set<string>();
  const bounds = kit.pieces
    .filter((p) => p.print)
    .map((p) => {
      p.geo.computeBoundingBox();
      return { p, box: p.geo.boundingBox! };
    });
  for (const { p, box } of bounds) {
    const boxes = [box];
    if (p.name.endsWith("bridge")) {
      const b = v.beamSize;
      boxes.length = 0;
      const top = box.clone();
      top.min.z = box.max.z - b;
      boxes.push(top);
      const left = box.clone(),
        right = box.clone();
      left.max.x = left.min.x + b;
      right.min.x = right.max.x - b;
      boxes.push(left, right);
    }
    for (const part of boxes) {
      for (const target of obstacles)
        if (part.intersectsBox(target.box))
          seen.add(p.name + " / " + target.name);
      for (const wire of wires)
        if (wire.pts.some((pt) => part.distanceToPoint(pt) < wire.radius))
          seen.add(p.name + " / " + wire.to + " wire");
    }
    if (
      p.name.startsWith("Front") &&
      bounds.some(
        (r) => r.p.name.startsWith("Rear") && box.intersectsBox(r.box),
      )
    )
      seen.add("Front and rear mounts overlap");
  }
  kit.warnings.push(...seen);
}

// Mount dimensions are edited in real millimetres like other components.
// Geometry construction follows the scene's common reference scale.
export function makeKit(lab: LabProps): Kit {
  const kit: Kit = { pieces: [], stock: [], warnings: [], heights: [] };
  const unit = hardwareScale(lab.v),
    ref = unit === 1 ? lab : referenceLab(lab);
  const raw = skin(ref.g, ref.v);
  for (const end of ends) {
    const index = kit.pieces.length,
      stock = kit.stock.length;
    try {
      station(kit, ref, end, raw, unit);
    } catch (e) {
      for (const p of kit.pieces.splice(index)) p.geo.dispose();
      kit.stock.length = stock;
      kit.heights.length = stock;
      kit.warnings.push(
        end +
          " · " +
          (e instanceof Error ? e.message : "Invalid support geometry"),
      );
    }
  }
  raw.dispose();
  inspect(kit, ref);
  if (!ref.v.chassis && kit.pieces.length && ref.v.wheelbase > 80) {
    const { deck, wheelbase, clearance, thickness } = ref.v;
    const pose = deckPose(ref.v);
    for (const sign of both)
      kit.pieces.push({
        name: (sign < 0 ? "Left" : "Right") + " deck rail",
        geo: new T.BoxGeometry(5, wheelbase - 80, 5)
          .translate(sign * (deck / 2 - 4), -wheelbase / 2, thickness + 2.5)
          .rotateX(pose.angle)
          .translate(0, 0, clearance),
        color: 0x475669,
        moving: false,
        print: true,
      });
  }
  if (unit !== 1) for (const p of kit.pieces) p.geo.scale(unit, unit, unit);
  return kit;
}
export function supportSTL(piece: Pick<Piece, "geo">) {
  const geo = piece.geo.clone().center();
  geo.computeBoundingBox();
  geo.translate(0, 0, -geo.boundingBox!.min.z);
  const mesh = new T.Mesh(geo);
  const data = new STLExporter().parse(mesh, { binary: true });
  geo.dispose();
  [mesh.material].flat().forEach((m) => m.dispose());
  return data.buffer;
}
