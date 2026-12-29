import { DesignConstraints } from "./DesignConstraints";
import { outlineError, vertices, problem, contour } from "./outline";
import {
  options as formulaOptions,
  printableFormula,
  type FormulaPart,
} from "./formulaParts";
import { bodyLength, validFormula, formulaPreset } from "./formula";
import { MountControls } from "./MountControls";
import { ChassisHeight } from "./ChassisHeight";
import { makeKit, supportSTL } from "./mounts";
import { PlatformButton, PowerPresets } from "./PresetControls";
import { RearDrive } from "./RearDrive";
import { useMemo, useState } from "react";
import {
  Box,
  Car,
  Download,
  FilePlus2,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { schedule, type WiringView } from "./kiosk";
import {
  Command,
  Controls,
  Metrics,
  Slider,
  VehicleField,
} from "./LabControls";
import { bench } from "./bench";
import {
  type Param,
  specs,
  deckCentre,
  hardwareScale,
  download,
  drive,
  servo,
  type Part,
  type LabProps,
} from "./vehicle";
import {
  loadPart,
  exportFitStrip,
  printOptions,
  type Printable,
} from "./fabrication";
import { CarScene } from "./CarScene";

import {
  AssemblyTree,
  initialInspection,
  type Inspection,
} from "./AssemblyTree";
import { templates, definition } from "./parts";
import { exportComponent } from "./componentGeometry";
import { FitChecks } from "./FitChecks";
function KioskControls({ lab }: { lab: LabProps }) {
  const { v, change } = lab;
  const routes = useMemo(() => schedule(lab), [v, lab.g, lab.workshop]);
  return (
    <section className="presetControls kioskPanel">
      <strong>Mall kiosk · rigid chassis</strong>
      <small>
        {v.motorCode === "Brushless" ? "Brushless" : "Brushed"} ESC · receiver,
        gyro, steering BEC and switched camera supply
      </small>
      <label>
        Camera power
        <select
          value={v.cameraFeed}
          onChange={(e) =>
            change({ cameraFeed: e.target.value === "esc" ? "esc" : "battery" })
          }
        >
          <option value="esc">ESC switched VBAT</option>
          <option value="battery">Battery branch</option>
        </select>
      </label>
      <small
        role="status"
        className={v.volts < 6 || v.volts > 12 ? "wireWarning" : ""}
      >
        OpenIPC · {v.volts} V nominal{" "}
        {v.volts < 6 || v.volts > 12 ? "outside" : "within"} 6–12 V input range.
        Verify voltage under load, connector pinouts and port ratings.
      </small>
      <details>
        <summary>Wiring schedule · {routes.length} leads</summary>
        {routes.map((r) => (
          <div className="wireRow" key={r.to + r.signal}>
            <span style={{ background: r.color }} />
            <div>
              {r.signal}
              <small>
                {r.from} → {r.to}
              </small>
            </div>
            <span>{r.routeMm} mm</span>
          </div>
        ))}
        <small>
          Assembled route estimates exclude slack and connectors. The sensor
          cable carries the camera connection from the transmitter.
        </small>
        <button
          onClick={() =>
            download(
              "kiosk-wiring.json",
              JSON.stringify(routes, null, 2),
              "application/json",
            )
          }
        >
          Download wiring
        </button>
      </details>
      <details>
        <summary>ESC and camera dimensions</summary>
        {(
          [
            "escW",
            "escL",
            "escH",
            "escX",
            "escY",
            "vtxW",
            "vtxL",
            "vtxH",
            "vtxX",
            "vtxY",
            "cameraSize",
          ] as const
        ).map((k) => (
          <VehicleField key={k} field={k} lab={lab} />
        ))}
      </details>
    </section>
  );
}
function Parts({
  lab,
  index,
  select,
}: {
  lab: LabProps;
  index: number;
  select: (n: number) => void;
}) {
  const { v, change } = lab,
    part = v.parts[index];
  const [error, fail] = useState("");
  function adjust(patch: Partial<Part>) {
    change({
      parts: v.parts.map((p, i) => (i === index ? { ...p, ...patch } : p)),
    });
  }
  return (
    <div className="parts">
      <label className="import">
        <FilePlus2 />
        Import STL
        <input
          type="file"
          accept=".stl"
          aria-label="Import STL"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            e.target.value = "";
            try {
              if (v.parts.length >= 10)
                throw Error("Up to ten STL parts per profile.");
              const model = await loadPart(file);
              change({ parts: [...v.parts, model] });
              select(v.parts.length);
              fail("");
            } catch (e) {
              fail((e as Error).message);
            }
          }}
        />
      </label>
      {error && <p className="warning">{error}</p>}
      {v.parts.length > 0 && (
        <>
          <div className="row">
            <select
              aria-label="Imported part"
              value={index}
              onChange={(e) => select(+e.target.value)}
            >
              {v.parts.map((p, i) => (
                <option key={i} value={i}>
                  {i + 1}. {p.name}
                </option>
              ))}
            </select>
            <button
              aria-label="Remove selected part"
              disabled={!part}
              onClick={() => {
                change({ parts: v.parts.filter((_, i) => i !== index) });
                select(0);
              }}
            >
              <Trash2 />
            </button>
          </div>
          {part && (
            <details open>
              <summary>Placement · mm</summary>
              {(["x", "y", "z", "roll", "pitch", "yaw", "scale"] as const).map(
                (k) => {
                  const angle = ["roll", "pitch", "yaw"].includes(k);
                  return (
                    <Slider
                      key={k}
                      label={"Part " + k}
                      value={part[k]}
                      min={angle ? -180 : k === "scale" ? 0.01 : -600}
                      max={angle ? 180 : k === "scale" ? 100 : 600}
                      step={angle ? 1 : k === "scale" ? 0.01 : 0.1}
                      unit={angle ? "°" : k === "scale" ? "×" : "mm"}
                      onChange={(n) => adjust({ [k]: n })}
                    />
                  );
                },
              )}
              <button onClick={() => adjust(deckCentre(v))}>
                Centre on deck
              </button>
            </details>
          )}
        </>
      )}
    </div>
  );
}

export function DesignLab({ lab, body }: { lab: LabProps; body: boolean }) {
  const [view, inspect] = useState({
    ...initialInspection,
    focus: lab.workshop.placements.some((i) => i.id === lab.part)
      ? lab.part
      : "",
  });
  function updateView(patch: Partial<Inspection>) {
    inspect((prev) => ({ ...prev, ...patch }));
    if (patch.focus === "shell") setShow(true);
    if (patch.focus) showParts(true);
  }
  const [lift, setLift] = useState(0);
  const [wiring, setWiring] = useState<WiringView>("all");
  const [show, setShow] = useState(body),
    [explode, separate] = useState(0),
    [shellOpacity, setShellOpacity] = useState(100),
    [selected, select] = useState(0),
    [hardware, showParts] = useState(true);
  const [which, choose] = useState<Printable | FormulaPart>(
    body ? "Body shell" : "Deck",
  );
  const [status, note] = useState("");
  const { v, g, change } = lab,
    s = servo(v, g, lab.command, lab.rows),
    motor = drive(v, g, lab.throttle, lab.workshop);
  const motorStatus = !motor.valid
    ? "Drive blocked"
    : lab.throttle === 0
      ? "Stopped"
      : (lab.throttle < 0 ? "Reverse" : "Forward") +
        " · " +
        Math.round(Math.abs(motor.rpm)).toLocaleString() +
        " rpm";
  const mounts = useMemo(() => makeKit(lab), [v, g, lab.workshop]);
  const checks = useMemo(() => bench(lab), [v, g, lab.rows, lab.workshop]);
  const issues = checks.filter((c) => !c.pass);
  const cover = checks.find((c) => c.label === "Formula cover");
  const formula = v.bodyStyle === "Formula 1";
  const formulaPart = formulaOptions(v).find((n) => n === which);
  const outlineIssue =
    v.chassis &&
    v.chassis.mode !== "Independent" &&
    (problem(vertices(v)) || problem(contour(v), true));
  const bodyValid =
    !outlineIssue &&
    v.arch + 2 * v.wall < v.overhang &&
    v.arch * 2 < v.wheelbase &&
    v.sill < g.diameter / 2 &&
    (v.bodyStyle === "Formula 1"
      ? validFormula(v, hardwareScale(v))
      : v.roof > g.diameter / 2 + v.arch + 11 * hardwareScale(v)) &&
    (!v.tagGap ||
      (v.tagGap > 2 * v.arch &&
        v.tagGap + v.arch + 2 * v.wall < v.overhang + v.rearExtra));
  return (
    <main>
      <Controls
        lab={lab}
        title={body ? "Body designer" : "Chassis assembly"}
        resetFields={
          body
            ? formula
              ? ["formulaStyle", "formulaAccent"]
              : []
            : ["clearance", "rearClearance", "frontSlot", "rearSlot"]
        }
        groups={
          body
            ? [
                ["Body envelope", ["bodyW", "roof", "cabin", "overhang"]],
                ...(formula
                  ? [
                      [
                        "Formula dimensions",
                        ["formulaTail", "cowlRise", "raceNumber"],
                      ] as [string, Param[]],
                    ]
                  : []),
                ["Wheel arches & print", ["arch", "sill", "wall"]],
                [
                  "Platform",
                  v.bodyStyle === "KMB"
                    ? ["wheelbase", "track", "tagGap", "rearExtra"]
                    : ["wheelbase", "track"],
                ],
              ]
            : [
                [
                  "Platform",
                  ["wheelbase", "track", "deck", "thickness", "screw"],
                ],
                [
                  "Battery layout",
                  ["packL", "packW", "packH", "packX", "packY"],
                ],
              ]
        }
      >
        <PlatformButton lab={lab} />
        <DesignConstraints lab={lab} />
        {body && formula && (
          <div className="presetControls formulaControls">
            <label>
              Formula body
              <select
                aria-label="Formula body"
                value={v.formulaStyle}
                onChange={(e) =>
                  change(
                    formulaPreset(
                      e.target.value as typeof v.formulaStyle,
                      v.modelScale,
                    ),
                  )
                }
              >
                {specs.formulaStyle.enum.map((f) => (
                  <option value={f} key={f}>
                    Formula {f}
                  </option>
                ))}
              </select>
            </label>
            <small>
              {v.formulaStyle === "GP"
                ? "Long nose and wide wings."
                : v.formulaStyle === "Kiosk"
                  ? "Thicker wing plates and a higher engine cover."
                  : "Short nose and tapered sidepods."}{" "}
              Switching styles resets both overhangs and cowl rise. Electronics
              stay in place.
            </small>
            <button
              onClick={() =>
                change(formulaPreset(v.formulaStyle, v.modelScale))
              }
            >
              Restore Formula dimensions
            </button>
            <label className="row">
              Livery accent{" "}
              <input
                type="color"
                aria-label="Livery accent"
                value={v.formulaAccent}
                onChange={(e) => change({ formulaAccent: e.target.value })}
              />
            </label>
            {cover && (
              <small className={cover.pass ? "mint" : "warning"}>
                {cover.info}
              </small>
            )}
            <small>
              Rear cover · {+(v.roof + v.cowlRise).toFixed(2)} mm high. Set rear
              overhang to zero to match the front.
            </small>
          </div>
        )}
        <ChassisHeight lab={lab} expanded={!body} />
        <MountControls
          lab={lab}
          kit={mounts}
          lift={show ? lift : 0}
          setLift={(n) => {
            setShow(true);
            showParts(true);
            setLift(n);
          }}
        />
        {body ? (
          <div className="swatches">
            {[
              "#e75829",
              "#f4c542",
              "#228d80",
              "#2973cd",
              "#e3e9ef",
              "#323843",
            ].map((c) => (
              <button
                key={c}
                aria-label={"Paint " + c}
                style={{ background: c }}
                aria-pressed={v.paint === c}
                onClick={() => change({ paint: c })}
              />
            ))}
            <input
              type="color"
              aria-label="Custom paint"
              value={v.paint}
              onChange={(e) => change({ paint: e.target.value })}
            />
          </div>
        ) : (
          <>
            {v.kiosk && <KioskControls lab={lab} />}
            <PowerPresets lab={lab} />
            <AssemblyTree lab={lab} view={view} change={updateView} />
            <RearDrive lab={lab} />
            <Parts
              lab={lab}
              index={selected}
              select={(i) => {
                select(i);
                updateView(initialInspection);
              }}
            />
          </>
        )}
      </Controls>
      <section className="workspace">
        <div className="card">
          <h2>
            {body ? <Car /> : <Box />}
            {body ? "Body shell" : "Rolling chassis"}{" "}
            <span className="spacer" />
            <small>mm · Z up</small>
          </h2>
          <div className="sceneBox">
            <CarScene
              lab={lab}
              measure={body ? "Shell" : "Selection"}
              focus={view.focus}
              solo={view.solo}
              hide={view.hidden}
              ghost={view.ghost}
              pick={
                body
                  ? undefined
                  : (k) => {
                      if (k.startsWith("import-")) {
                        select(Number(k.slice(7)));
                        updateView(initialInspection);
                      } else updateView({ focus: k });
                    }
              }
              body={show}
              opacity={shellOpacity / 100}
              selected={selected}
              explode={explode}
              wiring={wiring}
              mounts={mounts}
              lift={lift}
              hardware={hardware}
              animateDrive
            />
          </div>
          <div className="viewControls">
            <div className="labBar layers">
              <button aria-pressed={show} onClick={() => setShow(!show)}>
                Shell
              </button>
              <button
                aria-pressed={hardware}
                onClick={() => showParts(!hardware)}
              >
                Hardware
              </button>
              {v.kiosk && (
                <select
                  className="wireView"
                  aria-label="Wiring view"
                  value={wiring}
                  onChange={(e) => {
                    setWiring(e.target.value as WiringView);
                    showParts(true);
                  }}
                >
                  <option value="all">All wiring</option>
                  <option value="drive">Drive wiring</option>
                  <option value="video">Camera wiring</option>
                  <option value="off">Hide wiring</option>
                </select>
              )}
              <Slider
                label="Shell opacity"
                min={0}
                max={100}
                step={1}
                unit="%"
                value={shellOpacity}
                onChange={(n) => {
                  setShellOpacity(n);
                  setShow(true);
                }}
              />
              {!body && (
                <Slider
                  label="Explode"
                  min={0}
                  max={85}
                  step={1}
                  unit="mm"
                  value={explode}
                  onChange={separate}
                />
              )}
            </div>
            {!body && (
              <div className="sceneAction">
                <small>
                  {view.focus
                    ? "Selected · " +
                      (lab.workshop.library[
                        lab.workshop.placements.find((p) => p.id === view.focus)
                          ?.part ?? view.focus
                      ]?.name ??
                        templates[view.focus]?.name ??
                        "Component")
                    : "Select a component in the view or assembly tree"}
                </small>
                {view.focus && (
                  <>
                    <button onClick={() => updateView(initialInspection)}>
                      Clear
                    </button>
                    <button
                      onClick={() => {
                        lab.pick(view.focus);
                        lab.navigate(6);
                      }}
                    >
                      Edit part
                    </button>
                  </>
                )}
              </div>
            )}
            <Command lab={lab} />
            <div className="labBar layers">
              <Slider
                label="Motor input"
                min={-100}
                max={100}
                step={1}
                unit="%"
                value={lab.throttle}
                onChange={lab.setThrottle}
              />
              <button onClick={() => lab.setThrottle(0)}>Stop motor</button>
              <output aria-label="Motor direction">{motorStatus}</output>
            </div>
            <Metrics
              items={
                body
                  ? [
                      ["Length", bodyLength(v), "mm"],
                      [
                        v.chassis && v.chassis.mode !== "Independent"
                          ? "Base width"
                          : "Width",
                        v.bodyW,
                        "mm",
                      ],
                      ["Wall", v.wall, "mm"],
                    ]
                  : [
                      ["Wheelbase", v.wheelbase, "mm"],
                      ["Track", v.track, "mm"],
                      ["Rack", s.error ? undefined : s.rack, "mm"],
                    ]
              }
            />
            {which === "Deck" && outlineError(v) && (
              <div role="alert" className="errorBox">
                {outlineError(v)}
              </div>
            )}
            {cover && !cover.pass && (
              <div className="errorBox" role="alert">
                {cover.info}. Check the cowl rise, body width and component
                positions.
              </div>
            )}
            {s.error && (
              <div className="errorBox">
                <TriangleAlert />
                {s.error} · Assembly preview only
              </div>
            )}
            {(body || which === "Body shell" || formulaPart) && !bodyValid && (
              <div className="errorBox">
                {outlineIssue ||
                  (formula
                    ? "Check both overhangs, sidepod width, roof height and shell thickness."
                    : "Leave the wheel arches inside the bumpers and below the roof.")}
                Keep the sill below axle height.
              </div>
            )}
          </div>
        </div>
        <div className="card labBelow">
          <h2>
            <Download />
            Prototype parts
            <span className="spacer" />
            <small>{issues.length} bench warnings</small>
          </h2>
          <div className="exportParts">
            <select
              aria-label="Printable part"
              value={which}
              onChange={(e) => choose(e.target.value as typeof which)}
            >
              {printOptions.map((k) => (
                <option key={k}>{k}</option>
              ))}
              {formula && (
                <optgroup label="Formula parts">
                  {formulaOptions(v).map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </optgroup>
              )}
            </select>
            <button
              className="primary"
              disabled={
                (which === "Deck" && !!outlineError(v)) ||
                ((which === "Body shell" || formulaPart !== undefined) &&
                  !bodyValid)
              }
              onClick={() => {
                try {
                  if (which === "Fit strip") exportFitStrip(v);
                  else if (formulaPart) {
                    const geo = printableFormula(lab, formulaPart);
                    try {
                      download(
                        which + ".stl",
                        supportSTL({ geo }),
                        "model/stl",
                      );
                    } finally {
                      geo.dispose();
                    }
                  } else {
                    const key = {
                      "Servo horn": "horn",
                      "Tie rod": "tie",
                      Deck: "deck",
                      "Drag link": "link",
                      "Body shell": "shell",
                    }[which as Exclude<Printable, "Fit strip">];
                    exportComponent(definition(lab, key));
                  }
                  note(which + " exported in mm.");
                } catch (e) {
                  note((e as Error).message);
                }
              }}
            >
              Export STL
            </button>
            <button
              onClick={() =>
                download(
                  "assembly.json",
                  JSON.stringify(
                    {
                      setup: lab.id,
                      units: "mm",
                      layout: g,
                      workshop: lab.workshop,
                      vehicle: v,
                      checks: bench(lab),
                    },
                    null,
                    2,
                  ),
                  "application/json",
                )
              }
            >
              Assembly record
            </button>
          </div>
          {status && <p role="status">{status}</p>}
          <p>
            {formula && (which === "Body shell" || formulaPart !== undefined)
              ? "Choose the complete shell or assemble the centre body, nose and two sidepods at their matching seams. Wings, halo, intake, floor and diffuser print separately. Plan adhesive joints or your own fasteners. Paint and numbers are preview details."
              : which === "Body shell"
                ? "The shell has an open underside and solid window panels. Trim, spoiler, lighting and paint stay in the preview."
                : which === "Fit strip"
                  ? "Five bores from −0.2 to +0.2 mm around the chosen mount hole diameter, in 0.1 mm steps."
                  : "The deck includes four mounting holes. Bars have plain bores for bench fitting. Check actual fasteners, servo spline and bearing interfaces before use."}
          </p>
        </div>
        <FitChecks lab={lab} />
      </section>
    </main>
  );
}
