import { bodyLength, formulaPreset } from "./formula";
import { useState } from "react";
import { ChevronDown, LayoutTemplate } from "lucide-react";
import {
  packs,
  motorPreset,
  coreless,
  platform,
  platforms,
  scales,
  styles,
  type Style,
} from "./presets";
import { specs, type LabProps, type Vehicle } from "./vehicle";
import { VehicleField } from "./LabControls";
import type { Profile } from "./model";
import "./presets.css";

const silhouettes: Record<Style, string> = {
  Drift:
    "M3 34L8 23 28 20 41 10H59L73 19 94 23 98 34Z M9 20V15H1V12H20V15H12V20",
  "Formula 1":
    "M2 34V29H12L23 20 42 12 49 12 52 21 64 21 70 26 98 31V34Z M6 30V15H2V10H16V15H10V30",
  Defender: "M6 34V9H63L74 21H94V34Z M0 16H6V31H0Z",
  KMB: "M1 34V2H95L99 7V34Z",
  Hiace: "M3 34V7H85L97 24V34Z",
};
export function TemplatePicker({
  create,
  initial,
}: {
  create: (p: Profile, name: string) => void;
  initial: Vehicle;
}) {
  const [style, setStyle] = useState<Style>(initial.bodyStyle);
  const [size, setSize] = useState(initial.modelScale);
  const [kiosk, setKiosk] = useState(initial.kiosk);
  const [formula, setFormula] = useState<Vehicle["formulaStyle"]>();
  const profile = platform(style, size, kiosk),
    v = profile.vehicle!;
  if (style === "Formula 1" && formula)
    Object.assign(v, formulaPreset(formula, size));
  return (
    <div className="templatePicker">
      <div className="families">
        {styles.map((s) => (
          <button
            key={s}
            aria-pressed={s === style}
            onClick={() => {
              setStyle(s);
              setFormula(undefined);
              setKiosk(false);
              if (!scales(s).includes(size)) setSize(10);
            }}
          >
            <svg viewBox="0 0 100 44" aria-hidden="true">
              <path fill={platforms[s].paint} d={silhouettes[s]} />
              {s === "KMB" &&
                [7, 19].map((y) => (
                  <rect
                    key={y}
                    x="5"
                    y={y}
                    width="89"
                    height="7"
                    fill="#253343"
                  />
                ))}
              {(s === "Defender" || s === "Hiace") && (
                <path
                  d={
                    s === "Hiace" ? "M9 11H82L90 22H9Z" : "M11 12H60L67 21H11Z"
                  }
                  fill="#253343"
                />
              )}
              {(s === "KMB" ? [15, 29, 79] : [21, 79]).map((x) => (
                <circle
                  key={x}
                  cx={x}
                  cy="34"
                  r={s === "KMB" ? 6 : 8}
                  fill="#657482"
                  stroke="#0e131b"
                  strokeWidth="4"
                />
              ))}
            </svg>
            {platforms[s].name}
          </button>
        ))}
      </div>
      {(style === "Drift" || style === "Formula 1") && (
        <div className="scaleChoices">
          <button aria-pressed={!kiosk} onClick={() => setKiosk(false)}>
            Standard
          </button>
          <button
            aria-pressed={kiosk}
            onClick={() => {
              if (size > 18) setSize(10);
              setKiosk(true);
            }}
          >
            Mall kiosk
          </button>
        </div>
      )}
      {style === "Formula 1" && (
        <label>
          Formula body{" "}
          <select
            aria-label="Formula body"
            value={v.formulaStyle}
            onChange={(e) =>
              setFormula(e.target.value as Vehicle["formulaStyle"])
            }
          >
            {specs.formulaStyle.enum.map((f) => (
              <option value={f} key={f}>
                Formula {f}
              </option>
            ))}
          </select>
        </label>
      )}
      <strong>Scale</strong>
      <div className="scaleChoices">
        {scales(style).map((n) => (
          <button
            key={n}
            disabled={kiosk && n > 18}
            aria-pressed={size === n}
            onClick={() => setSize(n)}
          >
            1:{n}
          </button>
        ))}
      </div>
      <div className="templateSpec">
        <b>
          {platforms[style].name} · 1:{size}
        </b>
        <span>
          Shell · {+bodyLength(v).toFixed(2)} × {v.bodyW} ×{" "}
          {+(v.roof + v.cowlRise).toFixed(2)} mm
        </span>
        <span>
          Wheelbase · {v.wheelbase}
          {v.tagGap ? " + " + v.tagGap : ""} mm · {v.tagGap ? 6 : 4} wheels
        </span>
        <span>
          {v.motorCode} brushed · {v.volts} V · {v.packForm} ·{" "}
          {v.differential === "open" ? "Open differential" : "Locked spool"}
        </span>
        {kiosk && (
          <span>
            Rigid hubs · Velcro mounts · 2S LiPo · ESC with receiver, gyro and
            servo output · OpenIPC 6–12 V + roof camera
          </span>
        )}
      </div>
      <small>
        Editable starting dimensions.{" "}
        {size >= 32
          ? "Micro hardware and print clearances need individual checks. "
          : ""}
        {style === "KMB"
          ? "The third axle is passive. Driving tests use the driven wheelbase. "
          : ""}
        {style === "Formula 1" ? "Shell width excludes exposed tyres. " : ""}
        Save a copy to keep your changes.
      </small>
      <button
        className="primary"
        onClick={() =>
          create(profile, (kiosk ? "Kiosk " : "") + style + " 1-" + size)
        }
      >
        Create from template
      </button>
    </div>
  );
}
export function PlatformButton({ lab }: { lab: LabProps }) {
  return (
    <button
      className="platformButton"
      onClick={lab.newPlatform}
      aria-label="Platform templates"
    >
      <LayoutTemplate />
      {lab.v.kiosk ? "Kiosk · " : ""}
      {lab.v.bodyStyle} · 1:{lab.v.modelScale}
      <span className="spacer" />
      Templates
    </button>
  );
}
export function PowerPresets({
  lab,
  motor = false,
}: {
  lab: LabProps;
  motor?: boolean;
}) {
  const { v, change } = lab;
  const selected = packs.findIndex((p) =>
    Object.entries(p.values).every(([k, n]) => v[k as keyof Vehicle] === n),
  );
  return (
    <div className="presetControls">
      {motor && (
        <>
          <label>
            Motor preset
            <select
              aria-label="Motor preset"
              value={v.motorCode}
              onChange={(e) => change(motorPreset(e.target.value))}
            >
              {specs.motorCode.enum.map((c) => (
                <option key={c} value={c}>
                  {c === "Brushless"
                    ? "Brushless · 3650"
                    : c + (coreless(c) ? " · coreless brushed" : " · brushed")}
                </option>
              ))}
            </select>
          </label>
          {v.motorCode !== "Brushless" && (
            <small className={v.volts > v.ratedV ? "warning" : ""}>
              {v.volts > v.ratedV ? "Pack exceeds reference voltage. " : ""}
              Example winding · verify motor and ESC ratings. Bare can envelope,
              no gearhead.
            </small>
          )}
        </>
      )}
      <label>
        Battery preset
        <select
          aria-label="Battery preset"
          value={selected}
          onChange={(e) => change(packs[+e.target.value].values)}
        >
          <option value="-1" disabled>
            Custom pack
          </option>
          {packs.map(({ name, values: p }, i) => (
            <option key={name} value={i}>
              {name} · {p.volts} V
            </option>
          ))}
        </select>
      </label>
      <small>
        {v.series}S · {v.batteryType} · {v.packL} × {v.packW} × {v.packH} mm{" "}
        {v.capacity > 0
          ? " · " + ((v.volts * v.capacity) / 1000).toFixed(2) + " Wh"
          : ""}
      </small>
      {v.packForm === "18650" && (
        <small className="warning">
          18650 describes size. Verify chemistry on the pack label. Many are
          Li-ion.
        </small>
      )}
      <details>
        <summary>
          Battery properties
          <ChevronDown />
        </summary>
        {(["batteryType", "packForm"] as const).map((k) => (
          <label key={k}>
            {k === "batteryType" ? "Chemistry" : "Package"}
            <select
              value={v[k]}
              onChange={(e) => change({ [k]: e.target.value })}
            >
              {specs[k].enum.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        ))}
        {(motor
          ? ([
              "series",
              "capacity",
              "discharge",
              "packL",
              "packW",
              "packH",
            ] as const)
          : (["series", "capacity", "discharge", "volts"] as const)
        ).map((k) => (
          <VehicleField key={k} lab={lab} field={k} />
        ))}
        <small>
          Zero means unspecified for capacity and C rating. Check actual pack
          size including leads.
        </small>
      </details>
    </div>
  );
}
