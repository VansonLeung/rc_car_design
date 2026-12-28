import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Slider, VehicleField } from "./LabControls";
import { drive, type LabProps, type Param } from "./vehicle";
import { motorConflict, outputSpeeds } from "./transmission";

export function RearDrive({
  lab,
  expanded = false,
  motorLab = false,
}: {
  lab: LabProps;
  expanded?: boolean;
  motorLab?: boolean;
}) {
  const { v, change } = lab;
  const d = drive(v, lab.g, lab.throttle, lab.workshop);
  const [split, setSplit] = useState(25);
  const speeds = outputSpeeds(v, 1000, split);
  const preset = !d.bevel
    ? v.mount
    : v.motorTilt === 0
      ? "longitudinal"
      : v.motorTilt === 90
        ? "vertical"
        : "inclined";
  function select(value: string) {
    if (value === "left" || value === "right") change({ mount: value });
    else
      change({
        mount: "bevel",
        motorTilt:
          value === "vertical" ? 90 : value === "longitudinal" ? 0 : 45,
      });
  }
  const fields = (...keys: Param[]) =>
    keys.map((k) => <VehicleField lab={lab} field={k} key={k} />);
  return (
    <details className="rearDrive" open={expanded}>
      <summary>
        Rear drive · RL + RR
        <ChevronDown />
      </summary>
      <div className="params">
        <label className="property">
          Motor mount
          <select
            aria-label="Motor mounting"
            value={preset}
            onChange={(e) => select(e.target.value)}
          >
            <option value="right">Transverse · R</option>
            <option value="left">Transverse · L</option>
            <option value="longitudinal">Longitudinal</option>
            <option value="inclined">Inclined</option>
            <option value="vertical">Vertical</option>
          </select>
        </label>
        <label className="property">
          Drive motors
          <select
            aria-label="Drive motors"
            value={v.motorCount}
            onChange={(e) => change({ motorCount: Number(e.target.value) })}
          >
            <option value="1">Single motor</option>
            <option value="2">Twin motors</option>
          </select>
        </label>
        {d.bevel && (
          <>
            {fields("motorTilt")}
            <small>
              0° points forward, 90° up. A bevel stage turns drive into the rear
              axle.
            </small>
          </>
        )}
        <label className="property">
          Differential
          <select
            aria-label="Rear differential"
            value={v.differential}
            onChange={(e) =>
              change({
                differential: e.target.value === "open" ? "open" : "spool",
              })
            }
          >
            <option value="spool">Locked spool</option>
            <option value="open">Open differential</option>
          </select>
        </label>
        {fields("gearClock")}
        {v.motorCount === 2 && (
          <>
            {fields("motorSpread")}
            <small>
              Two matching motors share a spur. Separation sets the second
              pinion’s angle from the first.
            </small>
          </>
        )}
        {fields("gearPlane", "driveX")}
        <small>
          {d.bevel ? "" : "L and R select the gear side. "} Rotate the pinion
          around the spur. Gear plane offset moves the gears along the shaft.
        </small>
        {d.issue && (
          <div className="errorBox" role="status">
            {d.issue}. Preview only.
          </div>
        )}
        <details>
          <summary>
            Gear mesh · {d.spacing.toFixed(2)} mm
            <ChevronDown />
          </summary>
          {!motorLab && fields("pinion", "spur", "module", "motorZ")}
          {fields("centreTrim", "pinionShift")}
          <small>
            Nominal centres {d.centres.toFixed(2)} mm. Shaft height sets the
            starting position before rotation. Pinion slide adjusts face
            overlap.
          </small>
          <button
            onClick={() =>
              change({
                motorZ: 0,
                centreTrim: 0,
                pinionShift: 0,
                ...(motorConflict(v, d.centres) ? { motorSpread: 180 } : {}),
              })
            }
          >
            Return to mesh
          </button>
        </details>
        {d.open && (
          <details>
            <summary>
              Differential case
              <ChevronDown />
            </summary>
            {fields("diffWidth", "diffDiameter")}
          </details>
        )}
        <details>
          <summary>
            Output speed test
            <ChevronDown />
          </summary>
          <small>
            Illustration at 1,000 rpm carrier speed.{" "}
            {d.open
              ? "Choose the wheel speed difference. The mean stays constant."
              : "A spool locks both wheels together."}
          </small>
          {d.open && (
            <Slider
              label="Speed split"
              min={-100}
              max={100}
              step={1}
              value={split}
              onChange={setSplit}
              unit="%"
            />
          )}
          <output>
            RL {Math.round(speeds.left)} · RR {Math.round(speeds.right)} rpm
          </output>
        </details>
      </div>
    </details>
  );
}
