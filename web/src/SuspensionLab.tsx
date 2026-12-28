import { hardwareScale } from "./vehicle";
import { platform } from "./presets";
import { RearDrive } from "./RearDrive";
import { ChassisHeight } from "./ChassisHeight";
import { definition } from "./parts";
import { useState, useEffect, useRef } from "react";
import {
  Waypoints,
  Activity,
  ChevronDown,
  Play,
  Pause,
  RotateCcw,
} from "lucide-react";
import { CarScene } from "./CarScene";
import {
  config,
  fixedHub,
  opposite,
  level,
  evaluate,
  suspensionSpecs,
  corners,
  nominal,
  type Corner,
  type Setting,
  type Travel,
} from "./suspension";
import type { LabProps } from "./vehicle";
import { clamp, download } from "./vehicle";
import { Slider, Metrics, Command } from "./LabControls";
import { fmt, type Point } from "./model";

const sections: [string, Setting[]][] = [
  ["Arms & upright", ["lower", "upper", "upright", "rise", "upperRise"]],
  ["Alignment", ["camber", "toe"]],
  ["Shock & spring", ["shock", "tower", "spring", "damper"]],
  ["Travel limits", ["bump", "droop"]],
];
const units: Partial<Record<Setting, string>> = {
  camber: "°",
  toe: "°",
  shock: "%",
  spring: "N/mm",
  damper: "N·s/m",
};
const modes = [
  "Axle",
  "Single wheel",
  "Body roll",
  "Brake dive",
  "Rear squat",
  "Uneven road",
];
function offsets(
  lab: LabProps,
  corner: Corner,
  mode: string,
  input: number,
): Travel {
  const result = { ...level };
  for (const c of corners) {
    const s = config(lab.workshop, c);
    const k =
      mode === "Axle"
        ? Number(c[0] === corner[0])
        : mode === "Single wheel"
          ? Number(c === corner)
          : mode === "Body roll"
            ? corner[1] === c[1]
              ? 1
              : -1
            : mode === "Brake dive"
              ? c[0] === "F"
                ? 1
                : -0.5
              : mode === "Rear squat"
                ? c[0] === "R"
                  ? 1
                  : -0.5
                : c === "FL" || c === "RR"
                  ? 1
                  : -0.72;
    result[c] = clamp(k * input, -s.droop, s.bump);
  }
  return result;
}
export default function SuspensionLab({ lab }: { lab: LabProps }) {
  const [c, setCorner] = useState<Corner>("FL"),
    [mirror, setMirror] = useState(true),
    [mode, setMode] = useState("Axle"),
    [playing, play] = useState(false),
    [wheelsOff, removeWheels] = useState(false),
    [view, setView] = useState("3D axle");
  const unit = hardwareScale(lab.v);
  const diagram = view === "Diagram";
  const w = lab.workshop,
    sprung = w.suspension !== false,
    s = sprung
      ? config(w, c)
      : { ...fixedHub, upright: fixedHub.upright * unit },
    v = sprung ? lab.travel[c] : 0;
  const kin = evaluate(s, v),
    front = c[0] === "F";
  const range = !sprung
    ? []
    : Array.from({ length: 81 }, (_, i) => {
        const t = -s.droop + (i * (s.bump + s.droop)) / 80;
        return { ...evaluate(s, t), t };
      });
  const blocked = range.filter((p) => p.invalid);
  const outside = !sprung
    ? []
    : corners.filter((id) => evaluate(config(w, id), lab.travel[id]).invalid);
  const current = useRef(lab);
  current.current = lab;
  const setTravel = (x: number) => lab.moveSuspension(offsets(lab, c, mode, x));
  function edit(patch: Partial<typeof s>) {
    const next = { ...s, ...patch };
    const cornerSettings = { ...w.corners, [c]: next };
    if (mirror) cornerSettings[opposite(c)] = next;
    lab.setWorkshop({ ...w, corners: cornerSettings });
    const values = { ...lab.travel };
    for (const id of corners) {
      const setup = cornerSettings[id] ?? nominal;
      values[id] = clamp(values[id], -setup.droop, setup.bump);
    }
    lab.moveSuspension(values);
  }
  useEffect(() => {
    if (!playing || !sprung) return;
    const start = performance.now();
    let frame = 0,
      last = 0;
    function tick(time: number) {
      if (time - last >= 50) {
        const scalar = Math.sin((time - start) * 0.0018);
        const t = scalar * (scalar < 0 ? s.droop : s.bump);
        current.current.moveSuspension(
          offsets(current.current, c, mode, Math.round(t * 10) / 10),
        );
        last = time;
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, sprung, c, mode, s.bump, s.droop]);
  const path = (a: Point, b: Point, color: string, width = 3) => (
    <line
      x1={a[0]}
      x2={b[0]}
      y1={a[1]}
      y2={b[1]}
      stroke={color}
      strokeWidth={width * unit}
      strokeLinecap="round"
    />
  );
  const chartRange = Math.max(5, ...range.map((r) => Math.abs(r.camber)));
  const plot = (angle: number) => 62 - (46 * angle) / chartRange;
  const X = (n: number) => 50 + (510 * (n + s.droop)) / (s.bump + s.droop);
  const span = Math.max(68 * unit, s.lower + 6 * unit, s.upper + 6 * unit);
  const h = Math.max(sprung ? s.tower + 20 * unit : 0, 88 * unit);
  const frontWidth = 2 * (lab.g.pivot + lab.g.offset) + lab.g.width;
  const shellInside = lab.v.bodyW - 2 * lab.v.wall;
  const offset = front ? lab.g.offset : 8 * unit;
  const bearing = definition(lab, "bearing").values;
  const hex = definition(lab, "hex").values;
  const hubX = (kin.bottom[0] + kin.high[0]) / 2,
    hubZ = (kin.bottom[1] + kin.high[1]) / 2;
  const hubTransform = `translate(${hubX} ${hubZ}) rotate(${-kin.camber})`;

  return (
    <main>
      <aside className="card labSide">
        <h2>
          <Waypoints />
          {sprung ? "Double wishbone" : "Rigid chassis"}
          <span className="spacer" />
          {sprung && (
            <button
              aria-label="Reset suspension geometry"
              className="icon"
              onClick={() =>
                edit(
                  platform(lab.v.bodyStyle, lab.v.modelScale).workshop!.corners[
                    c
                  ]!,
                )
              }
            >
              <RotateCcw />
            </button>
          )}
        </h2>
        <label className="suspensionSwitch">
          <span>
            Suspension <small>All four wheels</small>
          </span>
          <input
            role="switch"
            type="checkbox"
            aria-label="Suspension"
            disabled={lab.v.kiosk}
            checked={sprung}
            onChange={(e) => {
              play(false);
              lab.moveSuspension(level);
              lab.setWorkshop({ ...w, suspension: e.target.checked });
            }}
          />
        </label>
        <ChassisHeight lab={lab} />
        <div className="tabs">
          {corners.map((id) => (
            <button
              key={id}
              aria-label={
                (id[0] === "F" ? "Front" : "Rear") +
                (id[1] === "L" ? " left" : " right")
              }
              aria-pressed={id === c}
              onClick={() => {
                if (id[0] !== c[0]) setView("3D axle");
                setCorner(id);
                play(false);
              }}
            >
              {id}
            </button>
          ))}
        </div>
        {sprung ? (
          <label className="mirror">
            <input
              type="checkbox"
              checked={mirror}
              onChange={(e) => setMirror(e.target.checked)}
            />
            Mirror edits across this axle
          </label>
        ) : (
          <p className="sideNote">
            Fixed brackets hold the hubs at zero camber and toe.{" "}
            {lab.v.kiosk
              ? "Mall kiosk chassis use rigid mounts."
              : "Turn suspension on to restore your corner settings."}
          </p>
        )}
        {front ? (
          <details open>
            <summary>
              Wheel clearance · {lab.id}
              <ChevronDown />
            </summary>
            <div className="params">
              <div className="tabs lockTest">
                {[-100, 0, 100].map((n) => (
                  <button
                    key={n}
                    aria-label={
                      n === 0
                        ? "Centre steering"
                        : n < 0
                          ? "Negative full steering"
                          : "Positive full steering"
                    }
                    aria-pressed={lab.command === n}
                    onClick={() => lab.setCommand(n)}
                  >
                    {n === 100 ? "+" : ""}
                    {n}%
                  </button>
                ))}
              </div>
              <Slider
                label="Hub offset"
                unit="mm"
                min={Math.min(-30, offset)}
                max={Math.max(30, offset)}
                value={offset}
                onChange={(x) => lab.updateLayout("offset", x)}
              />
              <small className={frontWidth > shellInside ? "warning" : ""}>
                Both fronts · {fmt(frontWidth, 1)} mm across tyres at zero
                heading. Shell interior {fmt(shellInside, 1)} mm.
              </small>
            </div>
          </details>
        ) : (
          <RearDrive lab={lab} expanded />
        )}
        {sprung &&
          sections.map(([title, list], i) => (
            <details key={title} open={i < 2}>
              <summary>
                {title}
                <ChevronDown />
              </summary>
              <div className="params">
                {list.map((k) => {
                  const rule = suspensionSpecs[k];
                  return (
                    <Slider
                      key={k}
                      label={rule.title}
                      value={s[k]}
                      min={rule.minimum}
                      max={rule.maximum}
                      unit={units[k] ?? "mm"}
                      onChange={(n) => edit({ [k]: n })}
                    />
                  );
                })}
              </div>
            </details>
          ))}
        {sprung && (
          <p className="sideNote">
            Arm lengths are measured in front view. Rise is the outer joint
            height above its inner pivot at rest. Positive camber tilts the
            wheel outward.
          </p>
        )}
      </aside>
      <section className="workspace">
        <div className="card">
          <h2>
            <Activity />
            {front ? "Front" : "Rear"} axle · {c}
            <span className="spacer" />
            <select
              aria-label="Suspension view"
              value={view}
              onChange={(e) => {
                setView(e.target.value);
                if (e.target.value === "Hub close-up") removeWheels(true);
              }}
            >
              <option>3D axle</option>
              <option>Hub close-up</option>
              <option>Diagram</option>
            </select>
          </h2>
          {diagram ? (
            <svg
              className="blueprint"
              aria-label="Front view linkage"
              viewBox={`${-span - 15 * unit} ${-h + 20 * unit} ${span + 80 * unit} ${h + 25 * unit}`}
            >
              <g transform="scale(1 -1)">
                <path
                  d="M-150 0H90M0 -50V100"
                  stroke="#536576"
                  strokeDasharray="2 2"
                  strokeWidth={0.35 * unit}
                />
                <g transform={hubTransform}>
                  {!wheelsOff && (
                    <rect
                      x={offset - lab.g.width / 2}
                      y={-lab.g.diameter / 2}
                      width={lab.g.width}
                      height={lab.g.diameter}
                      rx={3 * unit}
                      fill="#263747"
                      stroke="#a7c2d9"
                      strokeWidth={0.6 * unit}
                    />
                  )}
                </g>
                {sprung ? (
                  <>
                    {path(kin.l, kin.bottom, "#46bcaf")}
                    {path(kin.top, kin.high, "#46bcaf")}
                  </>
                ) : (
                  <>
                    {path(
                      [-17 * unit, -20 * unit],
                      [-17 * unit, 12.5 * unit],
                      "#68798e",
                      6,
                    )}
                    {path(
                      [-40 * unit, -20 * unit],
                      [-17 * unit, -20 * unit],
                      "#68798e",
                      7,
                    )}
                    {path([-17 * unit, -12.5 * unit], kin.bottom, "#7493b2", 5)}
                    {path([-17 * unit, 12.5 * unit], kin.high, "#7493b2", 5)}
                  </>
                )}
                {path(kin.bottom, kin.high, "#94abbd", 5)}
                <g transform={hubTransform}>
                  <rect
                    x={-bearing.depth / 2}
                    width={bearing.depth}
                    y={-bearing.od / 2}
                    height={bearing.od}
                    fill="#90aabe"
                    stroke="#465563"
                    strokeWidth={0.6 * unit}
                  />
                  <rect
                    x={offset - hex.depth}
                    width={hex.depth}
                    y={-hex.size / 2}
                    height={hex.size}
                    fill="#ed8f4d"
                  />
                  <rect
                    x={offset + 3.6 * unit}
                    width={2.3 * unit}
                    y={-bearing.bore / 2 - 1.8 * unit}
                    height={bearing.bore + 3.6 * unit}
                    fill="#ed8f4d"
                  />
                  {path(
                    [-6 * unit, 0],
                    [offset + 7 * unit, 0],
                    "#e0e6ed",
                    bearing.bore / unit,
                  )}
                </g>
                {sprung && path(kin.pickup, kin.mount, "#ff9447", 4)}
                {sprung && path(kin.l, kin.mount, "#68798e", 2)}
                {(sprung
                  ? [
                      kin.l,
                      kin.bottom,
                      kin.top,
                      kin.high,
                      kin.pickup,
                      kin.mount,
                    ]
                  : [kin.bottom, kin.high]
                ).map(([x, y], i) => (
                  <circle
                    key={i}
                    cx={x}
                    cy={y}
                    r={2 * unit}
                    fill="#13191e"
                    stroke="white"
                    strokeWidth={0.5 * unit}
                  />
                ))}
              </g>
            </svg>
          ) : (
            <div className="sceneBox">
              <CarScene
                key={c[0]}
                lab={lab}
                body={false}
                opacity={1}
                hardware
                selected={-1}
                explode={0}
                hubView={view === "Hub close-up" ? c : undefined}
                wheelsOff={wheelsOff}
                animateDrive={!front}
                axleView={front ? "F" : "R"}
              />
            </div>
          )}
          <div className="viewControls">
            <div className="miniBar">
              <button
                aria-pressed={wheelsOff}
                onClick={() => removeWheels(!wheelsOff)}
              >
                {wheelsOff ? "Show wheels" : "Wheels off"}
              </button>
              {sprung ? (
                <>
                  <select
                    aria-label="Suspension test"
                    value={mode}
                    onChange={(e) => {
                      setMode(e.target.value);
                      lab.moveSuspension(level);
                    }}
                  >
                    {modes.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                  <button className="primary" onClick={() => play(!playing)}>
                    {playing ? (
                      <>
                        <Pause />
                        Pause
                      </>
                    ) : (
                      <>
                        <Play />
                        Cycle travel
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => {
                      play(false);
                      lab.moveSuspension(level);
                    }}
                  >
                    Ride height
                  </button>
                </>
              ) : (
                <button onClick={() => lab.navigate(3)}>
                  View full assembly
                </button>
              )}
            </div>
            {sprung && (
              <div className="labBar">
                <Slider
                  label="Wheel travel"
                  value={v}
                  min={-s.droop}
                  max={s.bump}
                  unit="mm"
                  onChange={(x) => {
                    play(false);
                    setTravel(x);
                  }}
                />
              </div>
            )}
            {front && <Command lab={lab} />}
            {view === "Hub close-up" && (
              <p className="sideNote">
                {sprung
                  ? "The two wishbones support the knuckle."
                  : "The rigid bracket supports the knuckle."}{" "}
                Its Ø{bearing.od} mm bearing carries the Ø{bearing.bore} mm
                spindle. The orange {hex.size} mm hex seats against the wheel.
              </p>
            )}
            {outside.length > 0 && (
              <div className="errorBox">
                {outside.join(", ")} · Wishbone cannot reach this position.
                Preview only.
              </div>
            )}
            {sprung && (
              <>
                <Metrics
                  items={[
                    ["Camber", kin.invalid ? undefined : kin.camber, "°"],
                    ["Hub shift", kin.invalid ? undefined : kin.dx, "mm"],
                    [
                      "Shock length",
                      kin.invalid ? undefined : kin.length,
                      "mm",
                    ],
                    ["Motion ratio", kin.invalid ? undefined : kin.ratio, "×"],
                  ]}
                />
                <Metrics
                  items={[
                    [
                      "Wheel rate",
                      kin.invalid ? undefined : kin.wheelRate,
                      "N/mm",
                    ],
                    ["Spring ΔF", kin.invalid ? undefined : kin.force, "N"],
                    ["Axle toe", s.toe + config(w, opposite(c)).toe, "°"],
                    ["Travel", s.bump + s.droop, "mm"],
                  ]}
                />
              </>
            )}
          </div>
        </div>
        {sprung && (
          <div className="card labBelow">
            <h2>
              Camber through travel
              <span className="spacer" />
              <small>{blocked.length} / 81 blocked</small>
            </h2>
            <svg className="response" viewBox="0 0 610 143">
              {[-1, 0, 1].map((i) => (
                <g key={i}>
                  <path
                    stroke="#425464"
                    d={`M50 ${plot(i * chartRange)}H560`}
                  />
                  <text x="43" textAnchor="end" y={plot(i * chartRange) + 4}>
                    {fmt(i * chartRange, 1)}°
                  </text>
                </g>
              ))}
              {[-s.droop, 0, s.bump].map((d) => (
                <text key={d} x={X(d)} y="134" textAnchor="middle">
                  {d} mm
                </text>
              ))}
              {range.map((r, i) => (
                <circle
                  key={i}
                  cx={X(r.t)}
                  cy={plot(r.camber)}
                  r="2.6"
                  fill={r.invalid ? "#ff775e" : "#63dbc9"}
                />
              ))}
              <circle
                cx={X(v)}
                cy={plot(kin.camber)}
                r="5"
                fill="#ff853e"
                stroke="white"
              />
            </svg>
            <div className="miniBar">
              <button
                onClick={() =>
                  download(
                    "suspension-" + c + ".csv",
                    [
                      "travel_mm,camber_deg,hub_shift_mm,shock_mm,motion_ratio,status",
                      ...range.map((a) =>
                        a.invalid
                          ? a.t + ",,,,,blocked"
                          : [a.t, a.camber, a.dx, a.length, a.ratio, "ok"].join(
                              ",",
                            ),
                      ),
                    ].join("\n"),
                    "text/csv",
                  )
                }
              >
                Travel CSV
              </button>
              <button onClick={() => lab.navigate(3)}>
                View full assembly
              </button>
            </div>
            <p>
              Travel moves the lower ball joint relative to the chassis. Teal
              dots show reachable poses. The motion ratio is shock compression
              per unit of travel. Spring force is the change from ride height.
              These are prescribed poses. Toe is static and damping is recorded
              for later dynamic tests.
            </p>
          </div>
        )}
      </section>
    </main>
  );
}
