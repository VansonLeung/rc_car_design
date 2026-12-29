import { mountExtras } from "./vehicle";
import { textureImage } from "./surfaces";
import { useMemo, useState, useRef } from "react";
import {
  Library,
  Box,
  SlidersHorizontal,
  Search,
  Copy,
  Download,
  Plus,
  FileUp,
  Trash2,
  ChevronDown,
  Link2,
  ArrowUpRight,
} from "lucide-react";
import { CarScene } from "./CarScene";
import { Slider, Metrics } from "./LabControls";
import {
  unpack,
  builtIns,
  count,
  definition,
  keysFor,
  place,
  resizePart,
  templates,
  uid,
  updatePart,
  type Component,
  type Dimension,
  type Workshop,
} from "./parts";
import { extent, geometry, exportComponent } from "./componentGeometry";
import { loadPart } from "./fabrication";
import { download, type LabProps } from "./vehicle";
import { fmt } from "./model";
import schema from "../../docs/profile.schema.json";

function inventory(lab: LabProps) {
  const columns = [
    "Part",
    "Group",
    "Source",
    "Installed",
    "In stock",
    "To buy",
    "Unit cost",
    "Cost to buy",
    "Maker",
    "Model",
    "Supplier",
  ];
  const rows = keysFor(lab.workshop).map((k) => {
    const p = definition(lab, k),
      n = count(lab, k),
      buy = Math.max(0, n - p.stock);
    return [
      p.name,
      templates[p.template].category,
      p.process,
      n,
      p.stock,
      buy,
      p.cost,
      (buy * p.cost).toFixed(2),
      p.maker,
      p.model ||
        (k === "motor"
          ? lab.v.motorCode
          : k === "battery"
            ? [
                lab.v.series + "S",
                lab.v.volts + "V",
                lab.v.batteryType,
                lab.v.packForm,
                lab.v.capacity ? lab.v.capacity + "mAh" : "",
                lab.v.discharge ? lab.v.discharge + "C" : "",
              ]
                .filter(Boolean)
                .join(" ")
            : ""),
      p.supplier,
    ];
  });
  const quote = (s: unknown) =>
    '"' +
    String(s)
      .replace(/^[=+@-]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  download(
    "parts-list.csv",
    [columns, ...rows].map((row) => row.map(quote).join(",")).join("\r\n"),
    "text/csv",
  );
}

// Import detached definitions only. Do not overwrite car bindings or use
// identifiers supplied by a different profile.
function readPart(p: Component) {
  if (!p || !Object.hasOwn(templates, p.template))
    throw Error("Unrecognised part template.");
  const t = templates[p.template],
    rules = schema.$defs.Component;
  for (const key of rules.required)
    if (!Object.hasOwn(p, key)) throw Error("Missing " + key);
  for (const [k, val] of Object.entries(p)) {
    const rule = rules.properties[k as keyof Component];
    if (!Object.hasOwn(rules.properties, k)) throw Error("Unknown field " + k);
    if (k === "stl") {
      if (typeof val !== "string" || val.length > 12000000)
        throw Error("Invalid mesh");
      continue;
    }
    if (!("type" in rule)) continue;
    if (
      rule.type === "string" &&
      (typeof val !== "string" ||
        ("maxLength" in rule && val.length > rule.maxLength) ||
        ("enum" in rule && !rule.enum.includes(val)) ||
        ("pattern" in rule && !new RegExp(rule.pattern).test(val)))
    )
      throw Error("Invalid " + k);
    if (
      (rule.type === "number" || rule.type === "integer") &&
      (typeof val !== "number" ||
        !Number.isFinite(val) ||
        ("minimum" in rule && val < rule.minimum) ||
        ("maximum" in rule && val > rule.maximum) ||
        (rule.type === "integer" && !Number.isInteger(val)))
    )
      throw Error("Invalid " + k);
  }
  const dims = [...t.geometry, ...t.interfaces];
  const extra = [
    "unitScale",
    ...(["shell", "deck"].includes(p.template)
      ? [
          "deck",
          "clearance",
          "thickness",
          "styleIndex",
          "tagGap",
          "rearExtra",
          "kiosk",
          "formulaIndex",
          "formulaTail",
          "cowlRise",
          ...mountExtras,
        ]
      : []),
  ];
  if (
    !p.values ||
    Object.entries(p.values).some(
      ([key, n]) =>
        !Number.isFinite(n) ||
        Math.abs(n) > 2000 ||
        (!extra.includes(key) && !dims.some((d) => d.key === key)),
    ) ||
    (p.values.unitScale !== undefined &&
      !schema.$defs.Vehicle.properties.modelScale.enum.some(
        (n) => 10 / n === p.values.unitScale,
      ))
  )
    throw Error("Check dimensions");
  for (const d of dims) {
    const value = p.values[d.key];
    if (
      !Number.isFinite(value) ||
      value <
        d.min *
          (!d.source && d.unit === "mm" ? (p.values.unitScale ?? 1) : 1) ||
      value > d.max ||
      (d.step === 1 && !Number.isInteger(value))
    )
      throw Error("Invalid " + d.label);
  }
  geometry(p).dispose();
  return p;
}
export default function PartsDesigner({ lab }: { lab: LabProps }) {
  const { workshop: w, setWorkshop, pick, part: key } = lab;
  const [measure, setMeasure] = useState("");
  const [search, filter] = useState(""),
    [message, say] = useState(""),
    [bounds, showBounds] = useState(true);
  const [creating, create] = useState(false),
    [selected, choose] = useState("plate");
  const p = useMemo(() => definition(lab, key), [w, lab.v, lab.g, key]);
  const t = templates[p.template],
    installed = key === p.template;
  const keys = keysFor(w),
    used = count(lab, key);
  const info = useMemo(() => {
    try {
      const geo = geometry(p);
      const metrics = extent(geo);
      geo.dispose();
      return { ...metrics, error: "" };
    } catch (e) {
      return {
        error: (e as Error).message,
        size: undefined,
        volume: undefined,
      };
    }
  }, [p]);
  const latest = useRef(lab);
  latest.current = lab;
  async function readTexture(file: File) {
    try {
      const image = await textureImage(file);
      if (latest.current.part !== key) return;
      updatePart(latest.current, key, {
        texture: "Custom image",
        textureImage: image,
        textureRelief: 0,
      });
      say("");
    } catch (err) {
      say(err instanceof Error ? err.message : "Image could not be loaded.");
    }
  }
  const patch = (values: Partial<Component>) => updatePart(lab, key, values);
  const select = (id: string) => {
    pick(id);
    say("");
    create(false);
  };
  function add(item: Component) {
    if (Object.keys(w.library).length >= 199) {
      say("The library is full.");
      return;
    }
    const id = uid();
    setWorkshop({ ...w, library: { ...w.library, [id]: item } });
    filter("");
    select(id);
  }
  function remove() {
    if (!confirm("Remove " + p.name + " from this profile?")) return;
    const library = { ...w.library };
    delete library[key];
    setWorkshop({ ...w, library });
    select("horn");
  }
  async function read(file: File) {
    try {
      if (file.name.toLowerCase().endsWith(".stl")) {
        const part = await loadPart(file);
        add({
          ...definition(lab, "mesh"),
          name: part.name.slice(0, 80),
          stl: part.stl,
        });
      } else {
        if (file.size > 15000000) throw Error("Part file too large.");
        const data = JSON.parse(await file.text());
        if (data.format === "rc-assembly-1") {
          const copy = unpack(w, data, readPart);
          setWorkshop(copy.workshop);
          pick(copy.root);
          lab.navigate(3);
          return;
        }
        if (data.format !== "rc-part-1")
          throw Error("Choose a part JSON or STL.");
        add(readPart(data.part));
      }
    } catch (e) {
      say((e as Error).message);
    }
  }
  const text = (name: keyof Component, label: string) => (
    <label className="property">
      {label}
      <input
        type={name === "color" ? "color" : "text"}
        value={String(p[name])}
        maxLength={name === "name" ? 80 : name === "material" ? 64 : 100}
        onChange={(e) => patch({ [name]: e.target.value })}
      />
    </label>
  );
  const menu = (name: keyof Component, label: string, values: string[]) => (
    <label className="property">
      {label}
      <select
        value={String(p[name])}
        onChange={(e) => patch({ [name]: e.target.value })}
      >
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
  const number = (
    name: keyof Component,
    label: string,
    min: number,
    max: number,
    step: number,
    unit = "",
  ) => (
    <Slider
      label={label}
      value={Number(p[name])}
      min={min}
      max={max}
      step={step}
      unit={unit}
      onChange={(n) => patch({ [name]: n })}
    />
  );
  const dimensions = (dims: Dimension[]) =>
    dims.map((d) => (
      <Slider
        key={d.key}
        label={d.label}
        value={p.values[d.key]}
        min={Math.min(d.min, p.values[d.key])}
        max={Math.max(d.max, p.values[d.key])}
        step={d.step}
        unit={d.unit}
        onChange={(n) => resizePart(lab, key, d, n)}
      />
    ));
  const sections = [
    [
      "Geometry",
      <>
        {text("name", "Part name")}
        {dimensions(t.geometry)}
      </>,
    ],
    [
      "Appearance",
      <>
        {menu(
          "texture",
          "Texture",
          schema.$defs.Component.properties.texture.enum,
        )}
        {p.texture === "Custom image" && (
          <>
            <label className="import">
              {p.textureImage ? (
                <img
                  width={30}
                  height={30}
                  src={p.textureImage}
                  alt="Texture tile"
                />
              ) : (
                <FileUp />
              )}
              {p.textureImage ? "Replace image" : "Choose image"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-label="Upload texture"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) readTexture(file);
                  e.target.value = "";
                }}
              />
            </label>
            <small>
              PNG, JPEG or WebP. The profile stores a local copy up to 1024 px.
            </small>
          </>
        )}
        {p.textureImage && (
          <button
            onClick={() =>
              patch({
                textureImage: "",
                texture: p.texture === "Custom image" ? "Plain" : p.texture,
              })
            }
          >
            Remove image
          </button>
        )}
        {p.texture !== "Custom image" && text("color", "Colour")}
        {menu("finish", "Finish", ["Matte", "Satin", "Metal"])}
        {p.texture !== "Plain" && (
          <>
            {number("textureSize", "Tile width", 1, 200, 0.1, "mm")}
            {number("textureAngle", "Rotation", -180, 180, 1, "°")}
            {number("textureRelief", "Relief", 0, 100, 1, "%")}
          </>
        )}
        {number("opacity", "Opacity", 5, 100, 1, "%")}
        <small>
          Studio hides guides for PNG renders. Textures are visual only. STL
          keeps the original solid.
        </small>
      </>,
    ],
    [
      "Mechanical interfaces",
      <>
        {dimensions(t.interfaces)}
        {!t.interfaces.length && (
          <small>Use assembly placement to set the mesh origin.</small>
        )}
      </>,
    ],
    [
      "Motion",
      <>
        {menu("joint", "Joint", ["Fixed", "Revolute", "Sliding", "Ball joint"])}
        {p.joint !== "Fixed" && (
          <>
            {menu("axis", "Axis", ["X", "Y", "Z"])}
            {number(
              "minimum",
              "Lower limit",
              -360,
              360,
              0.1,
              p.joint === "Sliding" ? "mm" : "°",
            )}
            {number(
              "maximum",
              "Upper limit",
              -360,
              360,
              0.1,
              p.joint === "Sliding" ? "mm" : "°",
            )}
            {p.minimum > p.maximum && (
              <span className="warning">Lower limit exceeds upper limit.</span>
            )}
          </>
        )}
        <small>
          Use Joint position on added placements. Installed steering uses the
          rack and servo travel limits.
        </small>
      </>,
    ],
    [
      "Material",
      <>
        {text("material", "Material name")}
        {number("density", "Density", 0.01, 25, 0.01, "g/cm³")}
        {number("modulus", "Elastic modulus", 0, 1000, 0.1, "GPa")}
        {number("strength", "Strength", 0, 5000, 1, "MPa")}
        {number("friction", "Friction", 0, 3, 0.01)}
      </>,
    ],
    [
      "Manufacturing",
      <>
        {menu("process", "Source", [
          "Print",
          "Purchased",
          "Electronics",
          "Hardware",
        ])}
        {menu("orientation", "STL orientation", ["Flat", "On edge", "Upright"])}
        {number("tolerance", "Tolerance", 0, 2, 0.01, "mm")}
        {number("nozzle", "Nozzle Ø", 0.1, 2, 0.1, "mm")}
        {number("wall", "Wall target", 0.2, 12, 0.1, "mm")}
        <small>
          Print notes are saved with the part. Check wall thickness and fits in
          the slicer.
        </small>
      </>,
    ],
    [
      "Inventory",
      <>
        {text("maker", "Manufacturer")}
        {text("model", "Model")}
        {text("supplier", "Supplier")}
        {number("stock", "In stock", 0, 10000, 1)}
        {number("cost", "Unit cost", 0, 1000000, 0.01)}
        <small>
          {used} in use · {Math.max(0, used - p.stock)} to buy ·{" "}
          {fmt(Math.max(0, used - p.stock) * p.cost)} total cost
        </small>
      </>,
    ],
  ] as const;
  const dims = [...t.geometry, ...t.interfaces];
  const target = dims.find((d) => d.key === measure) ?? dims[0];
  const grouped = new Map<string, string[]>();
  for (const k of keys) {
    const item = definition(lab, k);
    const group = k === item.template ? templates[k].category : "My parts";
    if (
      ![item.name, group, item.process]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase())
    )
      continue;
    if (!grouped.has(group)) grouped.set(group, []);
    grouped.get(group)!.push(k);
  }
  return (
    <main className="designer">
      <aside className="card catalogue">
        <h2>
          <Library />
          Parts library
          <span className="spacer" />
          <small>{keys.length}</small>
        </h2>
        <label className="searchParts">
          <Search size={15} />
          <input
            type="search"
            placeholder="Find a part"
            aria-label="Find a part"
            value={search}
            onChange={(e) => filter(e.target.value)}
          />
        </label>
        <div className="miniBar">
          <button onClick={() => create(!creating)}>
            <Plus />
            New part
          </button>
          <label className="import">
            <FileUp />
            Import
            <input
              aria-label="Import part"
              type="file"
              accept=".json,.stl"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) read(file);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        {creating && (
          <div className="miniBar">
            <select
              value={selected}
              aria-label="Template"
              onChange={(e) => choose(e.target.value)}
            >
              {builtIns.map((k) => (
                <option value={k} key={k}>
                  {templates[k].name}
                </option>
              ))}
            </select>
            <button
              className="primary"
              onClick={() =>
                add({
                  ...definition(lab, selected),
                  name: templates[selected].name + " 1",
                })
              }
            >
              Create
            </button>
          </div>
        )}
        {!grouped.size && <p className="sideNote">No matching parts.</p>}
        {[...grouped]
          .sort(([a], [b]) =>
            a === "My parts" ? -1 : b === "My parts" ? 1 : 0,
          )
          .map(([group, list]) => (
            <details
              key={group}
              open={
                !!search ||
                list.includes(key) ||
                group === "Steering" ||
                group === "My parts"
              }
            >
              <summary>
                {group}
                <ChevronDown />
              </summary>
              {list.map((k) => {
                const item = definition(lab, k);
                return (
                  <button
                    key={k}
                    className="partChoice"
                    aria-pressed={k === key}
                    onClick={() => select(k)}
                  >
                    <i style={{ background: item.color }} />
                    {item.name || "Unnamed part"}
                    <span className="spacer" />
                    <small>×{count(lab, k)}</small>
                  </button>
                );
              })}
            </details>
          ))}
      </aside>
      <section className="workspace">
        <div className="card">
          <h2>
            <Box />
            {p.name || "Unnamed part"}
            <span className="spacer" />
            <small>
              {t.category} · {p.process}
            </small>
          </h2>
          <div className="sceneBox">
            <CarScene
              lab={lab}
              body={false}
              hardware={false}
              opacity={1}
              selected={-1}
              explode={0}
              measure="Part"
              preview={p}
              dimensioned={bounds}
            />
            {info.error && <div className="meshProblem">{info.error}</div>}
          </div>
          <div className="dimensionRail">
            <select
              aria-label="Dimension to drag"
              value={target.key}
              onChange={(e) => setMeasure(e.target.value)}
            >
              {dims.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.label}
                </option>
              ))}
            </select>
            <input
              type="range"
              min={target.min}
              max={target.max}
              step={target.step}
              aria-label="Drag preview dimension"
              value={p.values[target.key]}
              onChange={(e) => resizePart(lab, key, target, +e.target.value)}
            />
            <output>
              {p.values[target.key]} {target.unit}
            </output>
          </div>
          <div className="miniBar">
            <button aria-pressed={bounds} onClick={() => showBounds(!bounds)}>
              Bounds
            </button>
            <span className="spacer" />
            <small>Setup</small>
            {(["A", "B"] as const).map((id) => (
              <button
                key={id}
                aria-pressed={id === lab.id}
                onClick={() => lab.select(id)}
              >
                {id}
              </button>
            ))}
          </div>
          <Metrics
            items={[
              ["X", info.size?.x, "mm"],
              ["Y", info.size?.y, "mm"],
              ["Z", info.size?.z, "mm"],
              [
                "Solid mass",
                info.volume === undefined ? undefined : info.volume * p.density,
                "g",
              ],
            ]}
          />
        </div>
        <div className="card labBelow">
          <h2>
            <Link2 />
            {installed ? "Shared definition" : "Independent definition"}
            <span className="spacer" />
            <small>{used} in assembly</small>
          </h2>
          <div className="miniBar actions">
            <button
              className="primary"
              disabled={!!info.error || w.placements.length >= 256}
              onClick={() => {
                const instance = place(lab, key);
                setWorkshop({ ...w, placements: [...w.placements, instance] });
                lab.pick(instance.id);
                lab.navigate(3);
              }}
            >
              <Plus />
              Add to assembly
            </button>
            <button
              onClick={() => add({ ...p, name: p.name.slice(0, 74) + " copy" })}
            >
              <Copy />
              Duplicate
            </button>
            <button disabled={!!info.error} onClick={() => exportComponent(p)}>
              <Download />
              Export STL
            </button>
            <button
              disabled={!!info.error}
              onClick={() =>
                download(
                  p.name + ".part.json",
                  JSON.stringify({ format: "rc-part-1", part: p }, null, 2),
                  "application/json",
                )
              }
            >
              Part JSON
            </button>
            <button onClick={() => inventory(lab)}>Parts list CSV</button>
            {!installed && (
              <button disabled={used > 0} onClick={remove}>
                <Trash2 />
                Delete
              </button>
            )}
          </div>
          <p>
            {installed
              ? "Linked dimensions update the car. Duplicate to experiment separately."
              : "Edits apply to every placement of this definition."}{" "}
            {t.corner && installed
              ? "Arm and shock changes apply to both sides of this axle. "
              : ""}
            Solid mass uses the full volume and specified density. Fit models
            and gear teeth require physical verification.
          </p>
          {message && (
            <p role="alert" className="warning">
              {message}
            </p>
          )}
        </div>
      </section>
      <aside className="card labSide inspector" key={key}>
        <h2>
          <SlidersHorizontal />
          Part settings
          <span className="spacer" />
          <button
            className="icon"
            aria-label="View assembly"
            onClick={() => lab.navigate(3)}
          >
            <ArrowUpRight />
          </button>
        </h2>
        {sections.map(([title, body], i) => (
          <details key={title} open={i < 3}>
            <summary>
              {title}
              <ChevronDown />
            </summary>
            <div className="params">{body}</div>
          </details>
        ))}
      </aside>
    </main>
  );
}
