import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Slider, VehicleField } from "./LabControls";
import {
  download,
  hardwareScale,
  mountMethods,
  mountKeys,
  type LabProps,
  type Param,
  type MountMethod,
} from "./vehicle";
import { ends, methods, supportSTL, type Kit } from "./mounts";
import { platform } from "./presets";

export function MountControls({
  lab,
  kit,
  lift,
  setLift,
}: {
  lab: LabProps;
  kit: Kit;
  lift: number;
  setLift: (n: number) => void;
}) {
  const { v, change } = lab;
  const [choice, choose] = useState("");
  const pieces = kit.pieces.filter((p) => p.print);
  const selected = pieces.find((p) => p.name === choice) ?? pieces[0];
  const has = (m: MountMethod) => v.frontMount === m || v.rearMount === m;
  const fields = (keys: Param[]) =>
    keys.map((k) => <VehicleField key={k} lab={lab} field={k} />);
  const unit = hardwareScale(v);
  const active = v.frontMount !== "none" || v.rearMount !== "none";
  function restore() {
    const def = platform(v.bodyStyle, v.modelScale, v.kiosk).vehicle!;
    change({
      ...Object.fromEntries(mountKeys.map((k) => [k, def[k]])),
      frontMount: def.frontMount,
      rearMount: def.rearMount,
      magnetShape: def.magnetShape,
      magnetTarget: def.magnetTarget,
    });
    setLift(0);
  }
  return (
    <details className="mountPanel">
      <summary>
        Body mounting{" "}
        {kit.warnings.length > 0 && (
          <span className="warning">{kit.warnings.length} checks</span>
        )}
        <ChevronDown />
      </summary>
      <div className="presetControls">
        {ends.map((end) => (
          <label key={end}>
            {end === "front" ? "Front mount" : "Rear mount"}
            <select
              aria-label={end === "front" ? "Front mount" : "Rear mount"}
              value={v[`${end}Mount`]}
              onChange={(e) => change({ [`${end}Mount`]: e.target.value })}
            >
              {mountMethods.map((m) => (
                <option key={m} value={m}>
                  {methods[m]}
                </option>
              ))}
            </select>
          </label>
        ))}
        <button onClick={restore}>Restore preset mounts</button>
        <Slider
          label="Lift shell"
          min={0}
          max={Math.ceil(110 * unit)}
          step={0.5}
          value={lift}
          unit="mm"
          onChange={setLift}
        />
        {v.kiosk && (
          <small>
            Camera connector · {lift ? "separated" : "connected"} in preview
          </small>
        )}
        {active && (
          <>
            <small>{kit.heights.join(" · ")}</small>
            {kit.warnings.length ? (
              <div className="warning" role="alert">
                {kit.warnings.map((t) => (
                  <div key={t}>{t}</div>
                ))}
              </div>
            ) : (
              <small className="mint">No conflicts in the support checks</small>
            )}
            <small>
              Stations run rearward from the front axle as a percentage of
              wheelbase. Heights follow the inside of the shell.
            </small>
            <details>
              <summary>Beam and post geometry</summary>
              {ends.map(
                (e) =>
                  v[`${e}Mount`] !== "none" && (
                    <div key={e}>
                      {fields([
                        e === "front" ? "frontStation" : "rearStation",
                        e === "front" ? "frontSpan" : "rearSpan",
                        e === "front" ? "frontDrop" : "rearDrop",
                      ])}
                    </div>
                  ),
              )}
              {fields(["beamSize", "postD", "mountPlay"])}
            </details>
            {has("clips") && (
              <details>
                <summary>Clips and washers</summary>
                {fields(["clipBore", "clipPitch"])}
                <small>
                  Posts include two clip positions and a support collar. Export
                  the matching drilled shell after editing the post locations.
                </small>
              </details>
            )}
            {has("magnets") && (
              <details>
                <summary>Magnets and retainers</summary>
                <label>
                  Magnet shape
                  <select
                    value={v.magnetShape}
                    onChange={(e) =>
                      change({
                        magnetShape:
                          e.target.value === "square" ? "square" : "round",
                      })
                    }
                  >
                    <option value="round">Round</option>
                    <option value="square">Square</option>
                  </select>
                </label>
                <label>
                  Shell target
                  <select
                    value={v.magnetTarget}
                    onChange={(e) =>
                      change({
                        magnetTarget:
                          e.target.value === "steel" ? "steel" : "magnet",
                      })
                    }
                  >
                    <option value="steel">Steel plate</option>
                    <option value="magnet">Opposing magnet</option>
                  </select>
                </label>
                {fields(["magnetD", "magnetH", "capH"])}
                <small>
                  Pocket depths follow insert and retainer thickness. Secure
                  both caps and use secondary retention before public use.
                </small>
              </details>
            )}
            {has("velcro") && (
              <details>
                <summary>Velcro and alignment guides</summary>
                {fields(["padW", "padL", "padH", "padSeat", "padTilt"])}
              </details>
            )}
            <details>
              <summary>Mount hardware and STL</summary>
              {kit.stock.map((row) => (
                <small key={row}>{row}</small>
              ))}
              <small>
                Bond the rails to the deck, bridge feet to the rails, posts to
                the bridges and fitted shoes to the inside of the shell. Verify
                fasteners, material and clearances on a test print.
              </small>
              {selected && (
                <>
                  <label>
                    Printable support
                    <select
                      value={selected.name}
                      onChange={(e) => choose(e.target.value)}
                    >
                      {pieces.map((p) => (
                        <option key={p.name}>{p.name}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    onClick={() =>
                      download(
                        selected.name + ".stl",
                        supportSTL(selected),
                        "model/stl",
                      )
                    }
                  >
                    Export support STL
                  </button>
                </>
              )}
              <button
                onClick={() =>
                  download(
                    "body-mounts.txt",
                    [
                      ...kit.stock,
                      ...kit.heights,
                      ...pieces.map((p) => p.name + ".stl"),
                      ...kit.warnings,
                    ].join("\n"),
                    "text/plain",
                  )
                }
              >
                Download mount list
              </button>
            </details>
          </>
        )}
      </div>
    </details>
  );
}
