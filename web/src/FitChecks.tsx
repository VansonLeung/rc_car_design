import { useMemo } from "react";
import { checkFit, type LabProps } from "./vehicle";
export function FitChecks({ lab }: { lab: LabProps }) {
  const checks = useMemo(
    () => checkFit(lab.v, lab.g, lab.rows),
    [lab.v, lab.g, lab.rows],
  );
  return (
    <div className="card labBelow">
      <h2>
        Bench checks <span className="spacer" />
        <small>
          {checks.filter((c) => c.pass).length} / {checks.length} passed
        </small>
      </h2>
      <div className="checks">
        {checks.map((c) => (
          <div key={c.label}>
            <span className={c.pass ? "mint" : "warning"}>
              {c.pass ? "✓" : "!"}
            </span>
            <div>
              {c.label}
              <small>{c.info}</small>
            </div>
          </div>
        ))}
      </div>
      <p>
        Checks use 101 steering commands, nominal dimensions and selected
        component footprints. Verify suspension movement, printed fits and
        imported meshes separately.
      </p>
    </div>
  );
}
