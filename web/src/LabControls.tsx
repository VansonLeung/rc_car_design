import { useState, type CSSProperties, type ReactNode } from "react";
import { ChevronDown, SlidersHorizontal, RotateCcw } from "lucide-react";
import { colour, ids, fmt } from "./model";
import { clamp, defaults, specs, type LabProps, type Param } from "./vehicle";

const units: Partial<Record<Param, string>> = {
  lock: "°",
  trim: "°",
  volts: "V",
  kv: "rpm/V",
  pinion: "T",
  spur: "T",
  reduction: "×",
  cabin: "%",
  mass: "kg",
  thrust: "N",
  grip: "",
};
export function Slider({
  label,
  value,
  min,
  max,
  step = 0.1,
  unit = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  const [draft, set] = useState<string>();
  const commit = (n: number) =>
    onChange(clamp(Number((Math.round(n / step) * step).toFixed(5)), min, max));
  return (
    <div className="dimension labField">
      <span>{label}</span>
      <div className="inputBox">
        <input
          aria-label={label}
          type="number"
          min={min}
          max={max}
          step={step}
          value={draft ?? value}
          onChange={(e) => {
            set(e.target.value);
            if (
              e.target.validity.valid &&
              Number.isFinite(e.target.valueAsNumber)
            )
              commit(+e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={() => {
            if (draft) commit(+draft);
            set(undefined);
          }}
        />
        <small>{unit}</small>
      </div>
      <input
        type="range"
        className="parameter"
        aria-label={label + " slider"}
        min={min}
        max={max}
        step={step}
        value={value}
        style={
          {
            "--fill": (100 * (value - min)) / (max - min) + "%",
          } as CSSProperties
        }
        onChange={(e) => onChange(+e.target.value)}
      />
    </div>
  );
}
export function Controls({
  lab,
  title,
  groups,
  children,
}: {
  lab: LabProps;
  title: string;
  groups: [string, Param[]][];
  children?: ReactNode;
}) {
  const { v, id, select, change } = lab;
  return (
    <aside className="card labSide">
      <h2>
        <SlidersHorizontal />
        {title}
        <span className="spacer" />
        <button
          className="icon"
          title="Restore these dimensions"
          aria-label={"Reset " + title}
          onClick={() => {
            if (confirm("Restore these dimensions to their initial values?"))
              change(
                Object.fromEntries(
                  groups.flatMap(([, keys]) =>
                    keys.map((k) => [k, defaults[k]]),
                  ),
                ),
              );
          }}
        >
          <RotateCcw />
        </button>
      </h2>
      <div className="tabs">
        {ids.map((i) => (
          <button key={i} aria-pressed={id === i} onClick={() => select(i)}>
            <span className="dot" style={{ background: colour[i] }} />
            Setup {i}
          </button>
        ))}
      </div>
      {children}
      {groups.map(([heading, keys], i) => (
        <details key={heading} open={i < 2}>
          <summary>
            {heading}
            <ChevronDown />
          </summary>
          <div className="params">
            {keys.map((k) => {
              const spec = specs[k];
              return (
                <Slider
                  key={k}
                  label={spec.title}
                  min={spec.minimum}
                  max={spec.maximum}
                  step={
                    k === "grip" ||
                    k === "mass" ||
                    k === "module" ||
                    k === "reduction" ||
                    k === "link"
                      ? 0.01
                      : spec.type === "integer" || k === "kv"
                        ? 1
                        : 0.1
                  }
                  value={v[k]}
                  unit={units[k] ?? "mm"}
                  onChange={(n) => change({ [k]: n })}
                />
              );
            })}
          </div>
        </details>
      ))}
      <p className="sideNote">
        These parts are shared by steering setups A and B.
      </p>
    </aside>
  );
}
export function Metrics({
  items,
}: {
  items: [string, number | string | undefined, string][];
}) {
  return (
    <div className="readouts metrics">
      {items.map(([label, value, unit]) => (
        <div key={label}>
          <span>{label}</span>
          <b>
            {value === undefined
              ? "—"
              : typeof value === "number"
                ? fmt(value)
                : value}{" "}
            <small>{value === undefined ? "" : unit}</small>
          </b>
        </div>
      ))}
    </div>
  );
}
export function Command({ lab }: { lab: LabProps }) {
  return (
    <div className="labBar">
      <Slider
        label="Steering input"
        min={-100}
        max={100}
        step={1}
        unit="%"
        value={lab.command}
        onChange={lab.setCommand}
      />
      <button onClick={() => lab.setCommand(0)}>Neutral</button>
    </div>
  );
}
