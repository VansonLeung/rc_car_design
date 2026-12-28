import { useMemo, useState } from "react";
import {
  Box,
  Car,
  Download,
  FilePlus2,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { Command, Controls, Metrics, Slider } from "./LabControls";
import { checkFit, download, servo, type Part, type LabProps } from "./vehicle";
import {
  loadPart,
  exportPart,
  printOptions,
  type Printable,
} from "./fabrication";
import { CarScene } from "./CarScene";

import { FitChecks } from "./FitChecks";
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
              <button
                onClick={() =>
                  adjust({
                    x: 0,
                    y: -v.wheelbase / 2,
                    z: v.clearance + v.thickness,
                    roll: 0,
                    pitch: 0,
                    yaw: 0,
                  })
                }
              >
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
  const [show, setShow] = useState(body),
    [explode, separate] = useState(0),
    [opacity, fade] = useState(100),
    [selected, select] = useState(0),
    [hardware, showParts] = useState(true);
  const [which, choose] = useState<Printable>(body ? "Body shell" : "Deck");
  const [status, note] = useState("");
  const { v, g, change } = lab,
    s = servo(v, g, lab.command, lab.rows);
  const issues = useMemo(
    () => checkFit(v, g, lab.rows).filter((c) => !c.pass),
    [v, g, lab.rows],
  );
  const bodyValid =
    v.arch + 2 * v.wall < v.overhang &&
    v.arch * 2 < v.wheelbase &&
    v.sill < g.diameter / 2 &&
    v.roof > g.diameter / 2 + v.arch + 11;
  return (
    <main>
      <Controls
        lab={lab}
        title={body ? "Body designer" : "Chassis assembly"}
        groups={
          body
            ? [
                ["Body envelope", ["bodyW", "roof", "cabin", "overhang"]],
                ["Wheel arches & print", ["arch", "sill", "wall"]],
                ["Platform", ["wheelbase", "track"]],
              ]
            : [
                [
                  "Platform",
                  [
                    "wheelbase",
                    "track",
                    "deck",
                    "thickness",
                    "clearance",
                    "screw",
                  ],
                ],
                [
                  "Battery layout",
                  ["packL", "packW", "packH", "packX", "packY"],
                ],
              ]
        }
      >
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
          <Parts lab={lab} index={selected} select={select} />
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
              body={show}
              opacity={opacity / 100}
              selected={selected}
              explode={explode}
              hardware={hardware}
            />
          </div>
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
            <Slider
              label={body ? "Opacity" : "Explode"}
              min={body ? 5 : 0}
              max={body ? 100 : 85}
              step={1}
              unit={body ? "%" : "mm"}
              value={body ? opacity : explode}
              onChange={
                body
                  ? (n) => {
                      fade(n);
                      setShow(true);
                    }
                  : separate
              }
            />
          </div>
          <Command lab={lab} />
          <Metrics
            items={
              body
                ? [
                    ["Length", v.wheelbase + 2 * v.overhang, "mm"],
                    ["Width", v.bodyW, "mm"],
                    ["Wall", v.wall, "mm"],
                  ]
                : [
                    ["Wheelbase", v.wheelbase, "mm"],
                    ["Track", v.track, "mm"],
                    ["Rack", s.error ? undefined : s.rack, "mm"],
                  ]
            }
          />
          {s.error && (
            <div className="errorBox">
              <TriangleAlert />
              {s.error} · Assembly preview only
            </div>
          )}
          {(body || which === "Body shell") && !bodyValid && (
            <div className="errorBox">
              Leave the wheel arches inside the bumpers and below the roof. Keep
              the sill below axle height.
            </div>
          )}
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
              onChange={(e) => choose(e.target.value as Printable)}
            >
              {printOptions.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <button
              className="primary"
              disabled={which === "Body shell" && !bodyValid}
              onClick={() => {
                try {
                  exportPart(which, v, g);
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
                      vehicle: v,
                      checks: checkFit(v, g, lab.rows),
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
            {which === "Body shell"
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
