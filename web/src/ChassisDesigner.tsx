import { useMemo, useState } from "react";
import {
  ChevronDown,
  Download,
  Undo2,
  Redo2,
  Pentagon,
  Scissors,
} from "lucide-react";
import { Controls, Slider, Metrics } from "./LabControls";
import { DesignConstraints } from "./DesignConstraints";
import { PlatformButton } from "./PresetControls";
import { ChassisPlan } from "./ChassisPlan";
import { CarScene } from "./CarScene";
import { chassisChecks, wheelZones, hull } from "./adaptive";
import {
  choices,
  contour,
  vertices,
  outlineError,
  problem,
  preset,
  distance,
  type Chassis,
} from "./outline";
import { pieces, trim, type DeckPiece } from "./chassisCad";

import { download, type LabProps } from "./vehicle";
import { fmt, type Point } from "./model";
import { definition } from "./parts";
import { geometry, extent } from "./componentGeometry";
import { makeKit, supportSTL } from "./mounts";
import { Vector3 } from "three";
import "./chassis.css";

function metrics(lab: LabProps, piece: DeckPiece) {
  const { v } = lab;
  const def = definition(lab, "deck");
  const geo = geometry(def, piece);
  try {
    const { size, volume } = extent(geo);
    const pos = geo.attributes.position,
      index = geo.index;
    const vertex = (i: number) =>
      new Vector3().fromBufferAttribute(pos, index ? index.getX(i) : i);
    let sum = 0;
    const cg = new Vector3();
    for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
      const a = vertex(i),
        b = vertex(i + 1),
        c = vertex(i + 2);
      const vol = a.dot(b.clone().cross(c));
      sum += vol;
      cg.addScaledVector(a.add(b).add(c), vol / 4);
    }
    if (!Number.isFinite(sum) || Math.abs(sum) < 1e-6)
      throw Error("No printable volume");
    cg.divideScalar(sum);
    const { bedX = 220, bedY = 220 } = v.chassis ?? {};
    return {
      size,
      volume,
      mass: volume * def.density,
      cg,
      bed:
        (size.x <= bedX && size.y <= bedY) ||
        (size.y <= bedX && size.x <= bedY),
    };
  } finally {
    geo.dispose();
  }
}

export default function ChassisDesigner({ lab }: { lab: LabProps }) {
  const { v } = lab,
    c = v.chassis;
  const [selected, select] = useState(0),
    [grid, snap] = useState(1),
    [zones, showZones] = useState(true),
    [rulers, showRulers] = useState(true),
    [view, setView] = useState("Outline");
  type Snapshot = { chassis: Chassis | null; vertex: number };
  const [past, undo] = useState<Snapshot[]>([]),
    [future, redo] = useState<Snapshot[]>([]);
  const [note, setNote] = useState("");
  const [chosen, choose] = useState<DeckPiece>("Complete deck");
  const options = pieces(v),
    piece = options.includes(chosen) ? chosen : options[0];
  const p = vertices(v),
    i = Math.min(selected, p.length - 1),
    [x, y] = p[i];
  const error = outlineError(v);
  const invalid = !!(problem(p) || problem(contour(v), true));
  const info = useMemo(() => {
    if (error) return null;
    try {
      return metrics(lab, piece);
    } catch {
      return null;
    }
  }, [v, lab.workshop, piece, error]);
  const checks = useMemo(
    () => chassisChecks(lab),
    [v, lab.g, lab.rows, lab.workshop],
  );
  const mounts = useMemo(
    () => (!invalid ? makeKit(lab) : undefined),
    [invalid, v, lab.g, lab.workshop],
  );
  function save(next: Chassis | null, record = true) {
    if (record && JSON.stringify(c) === JSON.stringify(next)) return;
    if (record) {
      undo([...past.slice(-59), { chassis: c, vertex: i }]);
      redo([]);
    }
    setNote("");
    lab.change({ chassis: next });
  }
  function update(patch: Partial<Chassis>) {
    save({ ...c!, ...patch });
  }
  function shape(name: string) {
    select(0);
    choose("Complete deck");
    if (name === "Standard") {
      save(null);
      return;
    }
    const next = preset(v, name);
    if (c)
      Object.assign(next, {
        ...c,
        shape: name,
        front: next.front,
        rear: next.rear,
        waist: next.waist,
        points: [],
      });
    if (name === "Custom") {
      next.points = p;
      next.symmetric = !!c?.symmetric;
    }
    save(next);
  }
  function custom(points: Point[], record = true, symmetric = !!c?.symmetric) {
    if (points.length > 128 || points.length < 3) {
      setNote("Use 3 to 128 vertices.");
      return;
    }
    save(
      { ...(c ?? preset(v, "Custom")), points, shape: "Custom", symmetric },
      record,
    );
  }
  const mirror = ([a, b]: Point) =>
    p.findIndex(
      ([u, t]) => Math.abs(u + a) < 0.0001 && Math.abs(t - b) < 0.0001,
    );
  function move(j: number, q: Point, first = true) {
    const partner = c?.symmetric ? mirror(p[j]) : -1;
    const points = p.slice();
    if (partner >= 0 && partner !== j && Math.abs(q[0]) < 0.01)
      q = [Math.sign(p[j][0]) * 0.01, q[1]];
    points[j] = partner === j ? [0, q[1]] : q;
    if (partner >= 0 && partner !== j) points[partner] = [-q[0], q[1]];
    custom(points, first);
  }
  function insert(j: number) {
    const next = (j + 1) % p.length;
    const midpoint: Point = [
      (p[j][0] + p[next][0]) / 2,
      (p[j][1] + p[next][1]) / 2,
    ];
    const partner = c?.symmetric ? mirror(p[next]) : -1;
    const out: Point[] = [];
    let active = 0;
    p.forEach((q, k) => {
      out.push(q);
      if (k === j) {
        active = out.length;
        out.push(midpoint);
      } else if (k === partner) out.push([-midpoint[0], midpoint[1]]);
    });
    custom(out);
    select(active);
  }
  function remove() {
    const partner = c?.symmetric ? mirror(p[i]) : -1;
    custom(p.filter((_, j) => j !== i && j !== partner));
    select(0);
  }
  function mirrorSides() {
    if (!c) return;
    if (c.symmetric) {
      update({ symmetric: false });
      return;
    }
    if (p.every((pt) => mirror(pt) >= 0)) {
      update({ symmetric: true });
      return;
    }
    // Rebuild a single contour from the right half and its two centreline crossings.
    const half: Point[] = [];
    const first = p.findIndex(
      ([u], j) => u >= 0 && p[(j + p.length - 1) % p.length][0] < 0,
    );
    const crossing = ([a, b]: Point, [u, t]: Point): Point => [
      0,
      b + ((t - b) * a) / (a - u),
    ];
    if (first >= 0) {
      const seq = p.slice(first).concat(p.slice(0, first));
      if (seq[0][0] > 0) half.push(crossing(seq.at(-1)!, seq[0]));
      for (const [j, q] of seq.entries()) {
        if (q[0] < 0) {
          if (seq[j - 1][0] > 0) half.push(crossing(seq[j - 1], q));
          break;
        }
        half.push(q);
      }
    }
    const points = half.concat(
      half
        .slice()
        .reverse()
        .filter(([a]) => a > 0)
        .map(([a, b]): Point => [-a, b]),
    );
    if (problem(points)) {
      setNote("Cannot mirror this outline. Keep one connected right half.");
      return;
    }
    custom(points, true, true);
    select(0);
  }
  function autoTrim() {
    try {
      const { fronts } = wheelZones(lab);
      if (fronts.length !== 2)
        throw Error("Solve both steering wheels before trimming.");
      const zones = c?.symmetric
        ? [-1, 1].map((sign) =>
            hull(fronts.flat().map(([x, y]) => [sign * Math.abs(x), y])),
          )
        : fronts;
      const points = trim(p, zones, c?.tyre ?? preset(v, "Rectangle").tyre);
      if (
        points.length === p.length &&
        points.every((q) => p.some((a) => distance(q, a) < 0.002))
      )
        throw Error("Front tyre zones already clear.");
      custom(points);
      select(0);
    } catch (e) {
      setNote((e as Error).message);
    }
  }
  function exportDeck() {
    try {
      const geo = geometry(definition(lab, "deck"), piece);
      try {
        download(piece + ".stl", supportSTL({ geo }), "model/stl");
      } finally {
        geo.dispose();
      }
    } catch (e) {
      setNote((e as Error).message);
    }
  }
  const change = (
    key: keyof Chassis,
    label: string,
    min: number,
    max: number,
    step = 0.1,
  ) => (
    <Slider
      key={key}
      label={label}
      value={c![key] as number}
      min={min}
      max={max}
      step={step}
      unit="mm"
      onChange={(n) => update({ [key]: n })}
    />
  );
  const history = (back: boolean) => {
    const source = back ? past : future;
    if (!source.length) return;
    (back ? undo : redo)(source.slice(0, -1));
    (back ? redo : undo)([
      ...(back ? future : past),
      { chassis: c, vertex: i },
    ]);
    const item = source.at(-1)!;
    lab.change({ chassis: item.chassis });
    select(item.vertex);
    setNote("");
  };
  return (
    <main>
      <Controls
        lab={lab}
        title="Chassis designer"
        resetFields={["chassis"]}
        groups={[["Platform", ["deck", "wheelbase", "thickness", "screw"]]]}
      >
        <PlatformButton lab={lab} />
        <div className="presetControls deckOptions">
          <label>
            Chassis shape
            <select
              value={c?.shape ?? "Standard"}
              onChange={(e) => shape(e.target.value)}
            >
              <option>Standard</option>
              {choices.shape.enum.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          {!c && (
            <small>
              Original platform deck. Choose a shape or drag a vertex to start a
              custom polygon.
            </small>
          )}
          {c && c.shape !== "Custom" && (
            <>
              {change("front", "Front width", 1, 300)}
              {change("rear", "Rear width", 1, 300)}
              {["Narrow waist", "Diamond", "Formula"].includes(c.shape) &&
                change("waist", "Middle width", 1, 300)}
            </>
          )}
          {c && (
            <>
              <label className="deckToggle">
                <input
                  type="checkbox"
                  checked={c.symmetric}
                  onChange={mirrorSides}
                />
                Mirror left and right
              </label>
              <label className="deckToggle">
                <input
                  type="checkbox"
                  checked={c.fixed}
                  onChange={() => update({ fixed: !c.fixed })}
                />
                Lock standard screw centres
              </label>
              <label>
                Corner treatment
                <select
                  value={c.finish}
                  onChange={(e) => update({ finish: e.target.value })}
                >
                  {choices.finish.enum.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              {c.finish !== "Sharp" &&
                change(
                  "corner",
                  c.finish === "Round" ? "Corner radius" : "Chamfer setback",
                  0,
                  100,
                )}
            </>
          )}
        </div>
        <details open>
          <summary>
            Vertex {i + 1} of {p.length}
            <ChevronDown />
          </summary>
          <div className="params" key={i}>
            <Slider
              label="Vertex X"
              value={x}
              min={-2000}
              max={2000}
              step={0.001}
              unit="mm"
              onChange={(n) => move(i, [n, y])}
            />
            <Slider
              label="Vertex Y"
              value={y}
              min={-2000}
              max={2000}
              step={0.001}
              unit="mm"
              onChange={(n) => move(i, [x, n])}
            />
            <div className="deckActions">
              <button onClick={() => insert(i)}>Insert after</button>
              <button disabled={p.length <= 3} onClick={remove}>
                Delete vertex
              </button>
            </div>
            <small>
              Next edge {fmt(distance(p[i], p[(i + 1) % p.length]))} mm · Axles
              stay fixed
            </small>
          </div>
        </details>
        {c && (
          <details open>
            <summary>
              Construction
              <ChevronDown />
            </summary>
            <div className="presetControls deckOptions">
              <label>
                Structure
                <select
                  value={c.build}
                  onChange={(e) => {
                    choose("Complete deck");
                    update({
                      build: e.target.value,
                      ...(e.target.value === "Double deck"
                        ? {
                            height: Math.min(150, v.packH + v.chassis!.top + 5),
                          }
                        : {}),
                    });
                  }}
                >
                  {choices.build.enum.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              {c.build === "Modular" && (
                <small>
                  Three butt-jointed sections. Plan splice plates or adhesive
                  joints before printing.
                </small>
              )}
              {["Ladder", "Perimeter", "Ribbed", "Bathtub"].includes(c.build) &&
                change("rib", "Rib width", 0.1, 30)}
              {["Ribbed", "Bathtub", "Double deck"].includes(c.build) &&
                change("height", "Rise", 0.1, 150)}
              {c.build !== "Double deck" && (
                <label className="deckToggle">
                  <input
                    type="checkbox"
                    checked={c.bosses}
                    onChange={() => update({ bosses: !c.bosses })}
                  />
                  Screw bosses
                </label>
              )}
              {change("bedX", "Print bed X", 1, 2000, 1)}
              {change("bedY", "Print bed Y", 1, 2000, 1)}
            </div>
          </details>
        )}
        <DesignConstraints lab={lab} edit={update} />
      </Controls>
      <section className="workspace">
        <div className="card">
          <h2>
            <Pentagon /> {c?.shape ?? "Standard"} <span className="spacer" />
            <small>{c?.mode ?? "Independent"} · mm</small>
          </h2>
          <div className="deckActions deckToolbar">
            {["Outline", "Deck 3D", "Shell fit"].map((t) => (
              <button
                key={t}
                aria-pressed={view === t}
                onClick={() => setView(t)}
              >
                {t}
              </button>
            ))}
            <span className="spacer" />
            <button
              aria-label="Undo outline"
              disabled={!past.length}
              onClick={() => history(true)}
            >
              <Undo2 />
            </button>
            <button
              aria-label="Redo outline"
              disabled={!future.length}
              onClick={() => history(false)}
            >
              <Redo2 />
            </button>
          </div>
          {view === "Outline" ? (
            <>
              <ChassisPlan
                lab={lab}
                active={i}
                select={select}
                move={move}
                insert={insert}
                zones={zones}
                grid={grid}
                dimensions={rulers}
                invalid={!!error}
              />
              <div className="deckActions deckToolbar">
                <label>
                  Snap{" "}
                  <select
                    aria-label="Snap grid"
                    value={grid}
                    onChange={(e) => snap(+e.target.value)}
                  >
                    {[0, 0.1, 0.5, 1, 2, 5, 10].map((n) => (
                      <option key={n} value={n}>
                        {n ? n + " mm" : "Off"}
                      </option>
                    ))}
                  </select>
                </label>
                <button aria-pressed={zones} onClick={() => showZones(!zones)}>
                  Keep-out zones
                </button>
                <button
                  aria-pressed={rulers}
                  onClick={() => showRulers(!rulers)}
                >
                  Rulers
                </button>
                <button onClick={autoTrim} disabled={invalid}>
                  <Scissors />
                  Auto-trim
                </button>
              </div>
              <div className="deckLegend">
                <span>Drag a vertex · Click an edge to insert</span>
                {zones && (
                  <>
                    <b>Wheel &amp; steering sweep</b>
                    <b>Hardware</b>
                    <b>Low clearance</b>
                    <b>Overlap</b>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="sceneBox">
              <CarScene
                lab={lab}
                key={view}
                body={view === "Shell fit"}
                mounts={mounts}
                opacity={0.55}
                explode={0}
                selected={-1}
                hardware={view === "Shell fit"}
                measure={view === "Shell fit" ? "Shell" : "Part"}
                deckPiece={piece}
                preview={
                  view === "Deck 3D" ? definition(lab, "deck") : undefined
                }
              />
            </div>
          )}
          {(error || note || !info) && (
            <div role="alert" className="errorBox">
              {error ||
                note ||
                "Unable to build this section. Check the outline and construction."}
            </div>
          )}
          {!error && checks.some((r) => !r.pass) && (
            <div className="deckAlert">
              {checks
                .filter((r) => !r.pass)
                .map((r) => r.label)
                .join(" · ")}{" "}
              · See fit checks below
            </div>
          )}
          {info && (
            <Metrics
              items={[
                ["Length", info.size.y, "mm"],
                ["Width", info.size.x, "mm"],
                ["Height", info.size.z, "mm"],
              ]}
            />
          )}
          <div className="deckActions deckToolbar">
            {options.length > 1 && (
              <select
                aria-label="Deck piece"
                value={piece}
                onChange={(e) => choose(e.target.value as DeckPiece)}
              >
                {options.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            )}
            <button className="primary" disabled={!info} onClick={exportDeck}>
              <Download />
              Export deck STL
            </button>
            <button onClick={() => lab.navigate(3)}>Inspect assembly</button>
            <button onClick={() => lab.navigate(4)}>Edit body</button>
          </div>
        </div>
        <div className="card labBelow">
          <h2>Print &amp; fit checks</h2>
          <div className="deckReport">
            {info && (
              <>
                <p>
                  {piece} · {fmt(info.volume)} cm³ · {fmt(info.mass)} g at full
                  density ·{" "}
                  <strong className={info.bed ? "mint" : "warning"}>
                    {info.bed ? "Fits bed flat" : "Exceeds print bed"}
                  </strong>
                </p>
                <p>
                  Solid centroid from front axle and deck underside · X{" "}
                  {fmt(info.cg.x)} · Y {fmt(info.cg.y)} · Z {fmt(info.cg.z)} mm
                </p>
              </>
            )}
            {mounts?.warnings.map((text, i) => (
              <p className="warning" key={i}>
                {text}
              </p>
            ))}
            {checks.map((r) => (
              <p key={r.label}>
                <strong className={r.pass ? "mint" : "warning"}>
                  {r.label}
                </strong>{" "}
                · {r.info}
              </p>
            ))}
            <small>
              Plan checks cover the exterior outline. Inspect frame openings,
              mounting pads, wire paths and suspension at full travel in 3D
              before printing.
            </small>
          </div>
        </div>
      </section>
    </main>
  );
}
