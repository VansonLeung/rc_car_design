import { equipment } from "./adaptive";
import {
  deckCentre,
  mountKeys,
  mountMethods,
  specs,
  hardwareScale,
  type Param,
  type LabProps,
} from "./vehicle";
import { fields, type Key } from "./model";
import {
  config,
  opposite,
  suspensionSpecs,
  type Setting,
  type Corner,
  type Suspension,
} from "./suspension";
export type Component = {
  chassis?: import("./outline").Chassis | null;
  packages?: number[][] | null;
  template: string;
  name: string;
  values: Record<string, number>;
  color: string;
  material: string;
  density: number;
  modulus: number;
  strength: number;
  friction: number;
  process: string;
  orientation: string;
  tolerance: number;
  nozzle: number;
  wall: number;
  finish: string;
  texture: (typeof import("../../docs/profile.schema.json").$defs.Component.properties.texture.enum)[number];
  textureSize: number;
  textureAngle: number;
  textureRelief: number;
  textureImage: string;
  opacity: number;
  joint: string;
  axis: string;
  minimum: number;
  maximum: number;
  maker: string;
  model: string;
  supplier: string;
  stock: number;
  cost: number;
  stl?: string;
};
export type Placement = {
  id: string;
  part: string;
  parent?: string;
  displacement?: number;
  x: number;
  y: number;
  z: number;
  roll: number;
  pitch: number;
  yaw: number;
};
export type Workshop = {
  suspension?: boolean;
  library: Record<string, Component>;
  placements: Placement[];
  corners: Partial<Record<Corner, Suspension>>;
};
export const emptyWorkshop: Workshop = {
  library: {},
  placements: [],
  corners: {},
};
export const uid = () => crypto.randomUUID();
export type Dimension = {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  initial: number;
  unit: string;
  source?: "vehicle" | "layout" | "suspension";
};
const dim = (
  key: string,
  label: string,
  initial: number,
  min: number,
  max: number,
  step = 0.1,
  unit = "mm",
): Dimension => ({ key, label, initial, min, max, step, unit });
const car = (key: Param): Dimension => {
  const s = specs[key];
  return {
    ...dim(
      key,
      s.title,
      s.default,
      s.minimum,
      s.maximum,
      s.type === "integer" ? 1 : ["link", "module"].includes(key) ? 0.01 : 0.1,
      (
        {
          pinion: "T",
          spur: "T",
          kv: "rpm/V",
          volts: "V",
          cabin: "%",
        } as Partial<Record<Param, string>>
      )[key],
    ),
    source: "vehicle",
  };
};
const layout = (key: Key, max = 150): Dimension => ({
  ...dim(key, fields[key], 20, 0.1, max, 0.01),
  source: "layout",
});
const suspension = (key: Setting): Dimension => {
  const s = suspensionSpecs[key];
  return {
    ...dim(
      key,
      s.title,
      s.default,
      s.minimum,
      s.maximum,
      0.1,
      key === "shock" ? "%" : key === "spring" ? "N/mm" : "mm",
    ),
    source: "suspension",
  };
};
const thickness = dim("depth", "Part thickness", 3, 1, 15);
const bore = dim("bore", "Shaft bore", 5, 1, 16);
const od = dim("od", "Outside Ø", 11, 4, 45);
const size = dim("size", "Across flats", 12, 4, 24);
const gear = [
  car("module"),
  dim("face", "Face width", 4, 1, 12),
  dim("pressure", "Pressure angle", 20, 14, 30, 0.5, "°"),
  dim("lash", "Backlash", 0.05, 0, 0.5, 0.01),
  dim("holes", "Lightening holes", 6, 0, 10, 1, ""),
  dim("holeSize", "Opening Ø", 6, 1, 15),
];
type Template = {
  category: string;
  name: string;
  color: string;
  geometry: Dimension[];
  interfaces: Dimension[];
  process: string;
  joint: string;
  axis: string;
  count: number;
  corner?: Corner;
};
const spec = (
  category: string,
  name: string,
  color: string,
  geometry: Dimension[],
  interfaces: Dimension[] = [],
  count = 1,
  process = "Print",
  joint = "Fixed",
  axis = "Z",
  corner?: Corner,
): Template => ({
  category,
  name,
  color,
  geometry,
  interfaces,
  count,
  process,
  joint,
  axis,
  corner,
});
const blue = "#61a9e9",
  gold = "#ff9149",
  steel = "#adbed2",
  teal = "#41b9ad",
  carbon = "#506074";
const axleParts = (front: boolean): Record<string, Template> => {
  const c = front ? "FL" : "RL",
    name = front ? "Front" : "Rear";
  return Object.fromEntries(
    ["lower", "upper"]
      .map((key) => [
        c + key,
        spec(
          "Suspension",
          name + " " + key + " arm",
          teal,
          [
            suspension(key as Setting),
            dim("spread", "Pivot spread", 20, 10, 40),
            thickness,
          ],
          [car("screw")],
          2,
          "Print",
          "Revolute",
          "Y",
          c,
        ),
      ])
      .concat([
        [
          c + "shock",
          spec(
            "Suspension",
            name + " damper",
            gold,
            [
              suspension("tower"),
              suspension("shock"),
              suspension("spring"),
              dim("od", "Body Ø", 10, 5, 18),
            ],
            [car("screw")],
            2,
            "Purchased",
            "Sliding",
            "Z",
            c,
          ),
        ],
      ]),
  );
};
export const templates: Record<string, Template> = {
  horn: spec(
    "Steering",
    "Servo horn",
    blue,
    [
      car("horn"),
      thickness,
      dim("holes", "Link holes", 1, 1, 5, 1, ""),
      dim("pitch", "Hole spacing", 5, 2, 10),
    ],
    [car("screw"), dim("shaft", "Shaft bore", 3.2, 1, 8)],
    1,
    "Print",
    "Revolute",
  ),
  link: spec(
    "Steering",
    "Drag link",
    steel,
    [car("link"), thickness],
    [car("screw")],
    1,
    "Print",
    "Ball joint",
  ),
  rack: spec(
    "Steering",
    "Sliding rack",
    gold,
    [layout("rack"), dim("depth", "Rack thickness", 4, 2, 10)],
    [car("screw")],
    1,
    "Print",
    "Sliding",
    "X",
  ),
  tie: spec(
    "Steering",
    "Tie rod",
    steel,
    [layout("rod"), thickness],
    [car("screw")],
    2,
    "Print",
    "Ball joint",
  ),
  arm: spec(
    "Steering",
    "Steering arm",
    gold,
    [layout("arm", 70), thickness],
    [car("screw")],
    2,
    "Print",
    "Revolute",
  ),
  knuckle: spec(
    "Steering",
    "Steering knuckle",
    carbon,
    [
      dim("width", "Carrier width", 17, 10, 32),
      dim("height", "Carrier height", 25, 15, 48),
      dim("depth", "Carrier depth", 8, 3, 16),
    ],
    [dim("seat", "Bearing seat Ø", 11, 4, 26), car("screw")],
    4,
    "Print",
    "Revolute",
  ),
  ...axleParts(true),
  ...axleParts(false),
  output: spec(
    "Drivetrain",
    "Rear output case",
    carbon,
    [car("diffWidth"), car("diffDiameter")],
    [bore],
    1,
    "Purchased",
    "Revolute",
    "X",
  ),
  spur: spec(
    "Drivetrain",
    "Spur gear",
    steel,
    [car("spur"), ...gear],
    [bore],
    1,
    "Purchased",
    "Revolute",
    "X",
  ),
  pinion: spec(
    "Drivetrain",
    "Pinion gear",
    gold,
    [car("pinion"), ...gear.slice(0, 4)],
    [dim("bore", "Shaft bore", 3.2, 1, 12)],
    1,
    "Purchased",
    "Revolute",
    "X",
  ),
  tyre: spec(
    "Wheels",
    "Tyre",
    "#303846",
    [layout("diameter"), layout("width", 75)],
    [dim("rim", "Rim Ø", 42, 8, 120)],
    4,
    "Purchased",
    "Revolute",
    "X",
  ),
  hex: spec(
    "Wheels",
    "Wheel hex",
    gold,
    [size, thickness],
    [bore],
    4,
    "Hardware",
    "Revolute",
    "X",
  ),
  deck: spec(
    "Chassis",
    "Chassis deck",
    carbon,
    [car("wheelbase"), car("deck"), car("thickness")],
    [car("screw")],
  ),
  esc: spec(
    "Electronics",
    "ESC · receiver + gyro",
    "#244864",
    [car("escW"), car("escL"), car("escH")],
    [car("escX"), car("escY")],
    1,
    "Electronics",
  ),
  vtx: spec(
    "Electronics",
    "OpenIPC transmitter",
    "#197763",
    [car("vtxW"), car("vtxL"), car("vtxH")],
    [car("vtxX"), car("vtxY")],
    1,
    "Electronics",
  ),
  camera: spec(
    "Electronics",
    "Roof camera",
    "#354458",
    [car("cameraSize")],
    [],
    1,
    "Electronics",
  ),
  servo: spec(
    "Electronics",
    "Steering servo",
    "#32669a",
    [car("servoW"), car("servoH"), car("servoD")],
    [car("servoX"), car("servoY")],
    1,
    "Electronics",
  ),
  motor: spec(
    "Electronics",
    "Drive motor",
    steel,
    [car("motorL"), car("motorD"), car("kv")],
    [car("motorZ")],
    1,
    "Electronics",
    "Revolute",
    "X",
  ),
  battery: spec(
    "Electronics",
    "Battery",
    teal,
    [car("packL"), car("packW"), car("packH"), car("volts")],
    [car("packX"), car("packY")],
    1,
    "Electronics",
  ),
  screw: spec(
    "Fasteners",
    "Socket screw",
    steel,
    [
      dim("length", "Shank length", 6, 2, 60),
      dim("head", "Head Ø", 5.5, 3, 14),
    ],
    [dim("shaft", "Major Ø", 3, 1, 8)],
    4,
    "Hardware",
  ),
  bearing: spec(
    "Bearings",
    "Ball bearing",
    steel,
    [od, dim("depth", "Width", 4, 1, 20)],
    [bore],
    4,
    "Hardware",
    "Revolute",
    "X",
  ),
  shell: spec(
    "Body",
    "Body shell",
    "#e75829",
    [
      car("bodyW"),
      car("roof"),
      car("cabin"),
      car("overhang"),
      car("arch"),
      car("sill"),
      car("wall"),
    ],
    [car("wheelbase"), layout("diameter")],
  ),
  plate: spec(
    "Custom",
    "Mounting plate",
    teal,
    [
      dim("length", "Plate length", 40, 10, 200),
      dim("width", "Plate width", 24, 10, 150),
      thickness,
    ],
    [dim("edge", "Edge distance", 5, 1, 20), car("screw")],
    0,
  ),
  mesh: spec(
    "Custom",
    "Imported mesh",
    steel,
    [dim("scale", "Uniform scale", 1, 0.01, 100, 0.01, "×")],
    [],
    0,
    "Purchased",
  ),
};
export const builtIns = Object.keys(templates).filter((k) => k !== "mesh");
export const plainSurface = {
  texture: "Plain",
  textureSize: 10,
  textureAngle: 0,
  textureRelief: 30,
  textureImage: "",
};
export function definition(lab: LabProps, key: string): Component {
  const saved = lab.workshop.library[key];
  const ref = saved?.template ?? key;
  const t = templates[ref];
  const part: Component = saved
    ? { ...plainSurface, ...saved }
    : {
        ...plainSurface,
        template: ref,
        name: t.name,
        values: {},
        color: t.color,
        material: t.process === "Print" ? "PETG" : "Unspecified",
        density: t.process === "Print" ? 1.27 : 2.7,
        modulus: 0,
        friction: 0,
        strength: 0,
        process: t.process,
        orientation: "Flat",
        nozzle: 0.4,
        tolerance: 0.15,
        wall: 1.2,
        finish: "Satin",
        opacity: 100,
        joint: t.joint,
        axis: t.axis,
        minimum: t.joint === "Fixed" ? 0 : -60,
        maximum: t.joint === "Fixed" ? 0 : 60,
        maker: "",
        model: "",
        supplier: "",
        stock: 0,
        cost: 0,
      };
  const values: Record<string, number> = { ...part.values };
  const scale = key === ref ? hardwareScale(lab.v) : 1;
  if (key === ref && scale !== 1) values.unitScale = scale;
  if (key === "shell" || key === "deck") {
    part.chassis = lab.v.chassis;
    if (key === "shell") {
      if (lab.v.chassis)
        Object.assign(values, {
          deck: lab.v.deck,
          clearance: lab.v.clearance,
          thickness: lab.v.thickness,
        });
      part.packages =
        lab.v.chassis?.mode === "Adaptive fit"
          ? equipment(lab.v, lab.g).map((e) => e.box)
          : null;
      if (lab.v.kiosk) values.kiosk = 1;
      if (lab.v.bodyStyle === "Formula 1") {
        values.formulaIndex = specs.formulaStyle.enum.indexOf(
          lab.v.formulaStyle,
        );
        values.formulaTail = lab.v.formulaTail;
        values.cowlRise = lab.v.cowlRise;
      }
      values.frontKind = mountMethods.indexOf(lab.v.frontMount);
      values.rearKind = mountMethods.indexOf(lab.v.rearMount);
      values.squareMagnet = Number(lab.v.magnetShape === "square");
      values.doubleMagnet = Number(lab.v.magnetTarget === "magnet");
      for (const k of mountKeys) values[k] = lab.v[k];
    }
    values.styleIndex = specs.bodyStyle.enum.indexOf(lab.v.bodyStyle);
    values.tagGap = lab.v.tagGap;
    values.rearExtra = lab.v.rearExtra;
  }
  if (key === "pinion") values.bore ??= lab.v.shaftD;
  for (const d of [...t.geometry, ...t.interfaces]) {
    const k = d.key;
    if (key === ref && d.source === "vehicle") values[k] = lab.v[k as Param];
    else if (key === ref && d.source === "layout") values[k] = lab.g[k as Key];
    else if (key === ref && d.source === "suspension")
      values[k] = config(lab.workshop, t.corner!)[k as Setting];
    else values[k] ??= d.initial * (d.unit === "mm" ? scale : 1);
  }
  return { ...part, values, color: key === "shell" ? lab.v.paint : part.color };
}
export function updatePart(
  lab: LabProps,
  key: string,
  patch: Partial<Component>,
) {
  const item = { ...definition(lab, key), ...patch };
  const w = lab.workshop;
  if (key === "shell" && patch.color) lab.change({ paint: patch.color });
  // Shared dimensions are always read from the live car or active layout.
  if (key === item.template) {
    item.values = { ...item.values };
    const t = templates[key];
    for (const d of [...t.geometry, ...t.interfaces])
      if (d.source) delete item.values[d.key];
  }
  lab.setWorkshop({ ...w, library: { ...w.library, [key]: item } });
}
export function resizePart(
  lab: LabProps,
  key: string,
  d: Dimension,
  n: number,
) {
  const item = definition(lab, key);
  if (item.template === key) {
    if (d.source === "vehicle") return lab.change({ [d.key]: n });
    if (d.source === "layout") return lab.updateLayout(d.key as Key, n);
    if (d.source === "suspension") {
      const c = templates[key].corner!,
        w = lab.workshop;
      const modified = (corner: Corner) => ({
        ...config(w, corner),
        [d.key]: n,
      });
      return lab.setWorkshop({
        ...w,
        corners: {
          ...w.corners,
          [c]: modified(c),
          [opposite(c)]: modified(opposite(c)),
        },
      });
    }
  }
  updatePart(lab, key, { values: { ...item.values, [d.key]: n } });
}
export const keysFor = (w: Workshop) => [
  ...builtIns,
  ...Object.keys(w.library).filter((k) => !builtIns.includes(k)),
];
export function installedCount({ workshop: w, v }: LabProps, k: string) {
  if (!v.kiosk && ["esc", "vtx", "camera"].includes(k)) return 0;
  if (w.suspension === false && templates[k]?.corner) return 0;
  if (v.tagGap > 0 && ["tyre", "hex", "bearing", "knuckle"].includes(k))
    return templates[k].count + 2;
  return k === "motor" || k === "pinion"
    ? v.motorCount
    : (templates[k]?.count ?? 0);
}
export function count(lab: LabProps, k: string) {
  return (
    installedCount(lab, k) +
    lab.workshop.placements.filter((p) => p.part === k).length
  );
}
export function place(lab: LabProps, part: string, parent?: string): Placement {
  return {
    id: uid(),
    part,
    parent,
    ...(parent
      ? { x: 0, y: 0, z: 0, roll: 0, pitch: 0, yaw: 0 }
      : deckCentre(lab.v)),
  };
}

// Portable subassemblies snapshot the live dimensions, then remap references
// on import so no identifiers or shared definitions leak between cars.
export function bundle(lab: LabProps, ids: Set<string>) {
  const nodes = lab.workshop.placements
    .filter((p) => ids.has(p.id))
    .map((p) => ({
      ...p,
      parent: p.parent && ids.has(p.parent) ? p.parent : undefined,
    }));
  const definitions = Object.fromEntries(
    nodes.map((p) => [p.part, definition(lab, p.part)]),
  );
  return { format: "rc-assembly-1", nodes, definitions };
}
export function unpack(
  w: Workshop,
  data: ReturnType<typeof bundle>,
  validate: (p: Component) => Component,
) {
  const entries = Object.entries(data.definitions);
  if (
    entries.length + Object.keys(w.library).length > 199 ||
    !Array.isArray(data.nodes) ||
    !data.nodes.length ||
    w.placements.length + data.nodes.length > 256
  )
    throw Error("Invalid assembly size");
  const refs = new Map<string, string>(),
    ids = new Map<string, string>();
  const library = { ...w.library },
    placements = [...w.placements];
  for (const [key, item] of entries) {
    const id = uid();
    library[id] = validate(item);
    refs.set(key, id);
  }
  for (const node of data.nodes) {
    const {
      id,
      part,
      parent,
      x,
      y,
      z,
      roll,
      pitch,
      yaw,
      displacement = 0,
    } = node;
    const valid = (n: number, b: number) =>
      Number.isFinite(n) && Math.abs(n) <= b;
    if (
      !valid(displacement, 360) ||
      typeof id !== "string" ||
      ids.has(id) ||
      !refs.has(part) ||
      (parent !== undefined && !ids.has(parent)) ||
      ![x, y, z].every((n) => valid(n, 2000)) ||
      ![roll, pitch, yaw].every((n) => valid(n, 180))
    )
      throw Error("Invalid assembly placement");
    const newId = uid();
    ids.set(id, newId);
    placements.push({
      id: newId,
      displacement,
      part: refs.get(part)!,
      parent: parent ? ids.get(parent) : undefined,
      x,
      y,
      z,
      roll,
      pitch,
      yaw,
    });
  }
  return {
    workshop: { ...w, library, placements },
    root: ids.get(data.nodes[0].id)!,
  };
}
