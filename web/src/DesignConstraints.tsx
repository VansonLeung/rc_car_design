import { ChevronDown, Pentagon } from "lucide-react";
import { choices, type Chassis } from "./outline";
import { Slider } from "./LabControls";
import type { LabProps } from "./vehicle";

export function DesignConstraints({
  lab,
  edit,
}: {
  lab: LabProps;
  edit?: (patch: Partial<Chassis>) => void;
}) {
  const c = lab.v.chassis;
  const update =
    edit ??
    ((patch: Partial<Chassis>) => lab.change({ chassis: { ...c!, ...patch } }));
  if (!c && edit) return null;
  return (
    <details className="designConstraints" open={!!edit}>
      <summary>
        Design constraints <ChevronDown />
      </summary>
      <div className="presetControls">
        {!edit && (
          <button onClick={() => lab.navigate(8)}>
            <Pentagon /> {c?.shape ?? "Standard"} · Edit chassis
          </button>
        )}
        {c ? (
          <>
            <label>
              Shell adaptation
              <select
                value={c.mode}
                onChange={(e) => update({ mode: e.target.value })}
              >
                {choices.mode.enum.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <small>
              {c.mode === "Independent"
                ? "Use the original body profile."
                : c.mode === "Follow chassis"
                  ? "Follow the outer deck edges between the wheel openings."
                  : "Allow space for the deck, electronics and drivetrain. Inspect the wheel openings and cable paths."}
            </small>
            {(
              [
                ["side", "Side clearance"],
                ["top", "Component clearance"],
                ["cable", "Cable allowance"],
                ["smooth", "Shell blending"],
                ["tyre", "Tyre clearance"],
                ["edge", "Hole edge margin"],
              ] as const
            ).map(([key, label], i) =>
              i < 4 &&
              (c.mode === "Independent" ||
                (c.mode === "Follow chassis" &&
                  (i === 1 || i === 2))) ? null : (
                <Slider
                  key={key}
                  label={label}
                  value={c[key]}
                  min={0}
                  max={choices[key].maximum}
                  step={0.1}
                  unit="mm"
                  onChange={(n) => update({ [key]: n })}
                />
              ),
            )}
          </>
        ) : (
          <small>
            Choose a chassis shape to enable adaptive shells and clearance
            controls.
          </small>
        )}
      </div>
    </details>
  );
}
