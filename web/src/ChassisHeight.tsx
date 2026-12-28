import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { screwTipHeight } from "./bench";
import { bracket, bracketSTL, type BracketPart } from "./brackets";
import { corners, type Corner } from "./suspension";
import { Slider } from "./LabControls";
import { platform } from "./presets";
import {
  clamp,
  deckPose,
  drive,
  download,
  specs,
  type LabProps,
} from "./vehicle";

const mm = (n: number) => +n.toFixed(3);

function RigidBrackets({ lab }: { lab: LabProps }) {
  const [corner, select] = useState<Corner>("FL");
  const [kind, choose] = useState<BracketPart>("Slotted plate");
  const b = bracket(lab, corner);
  return (
    <details className="rigidBrackets">
      <summary>
        Adjustable rigid brackets <ChevronDown />
      </summary>
      <div className="params">
        {(["frontSlot", "rearSlot"] as const).map((k) => (
          <Slider
            key={k}
            label={specs[k].title}
            value={lab.v[k]}
            min={specs[k].minimum}
            max={specs[k].maximum}
            step={0.001}
            unit="mm"
            onChange={(n) => lab.change({ [k]: n })}
          />
        ))}
        <small>
          Slots centre on the chosen ride heights. Loosen both bolts to slide
          each plate, then clamp it in place.
        </small>
        <div className="heightReadings">
          <span>Front adjustment</span>
          <b>±{mm(lab.v.frontSlot / 2)} mm</b>
          <span>Rear adjustment</span>
          <b>±{mm(lab.v.rearSlot / 2)} mm</b>
        </div>
        <div className="bracketSelect">
          <select
            aria-label="Bracket corner"
            value={corner}
            onChange={(e) => select(e.target.value as Corner)}
          >
            {corners.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            aria-label="Bracket part"
            value={kind}
            onChange={(e) => choose(e.target.value as BracketPart)}
          >
            <option>Slotted plate</option>
            <option>Rail block</option>
          </select>
        </div>
        <small>
          {corner} · two Ø{mm(b.radius * 2)} mm holes · {mm(2 * b.pitch)} mm
          apart. Fit the block to the rail and the plate to the hub support.
        </small>
        {b.issue && <small className="warning">{b.issue}</small>}
        <button
          disabled={!!b.issue}
          onClick={() =>
            download(
              corner + " " + kind + ".stl",
              bracketSTL(lab, corner, kind),
              "model/stl",
            )
          }
        >
          Export bracket STL
        </button>
        <small>
          Prototype parts. Check bolt fit, steering and shaft clearance through
          the adjustment range before printing.
        </small>
      </div>
    </details>
  );
}

export function ChassisHeight({
  lab,
  expanded = false,
}: {
  lab: LabProps;
  expanded?: boolean;
}) {
  const { v, g, change, workshop } = lab;
  const { minimum, maximum, title } = specs.clearance;
  const linked = v.rearClearance == null;
  const pose = deckPose(v);
  const { front, rear, rake } = pose;
  const tip = mm(screwTipHeight(lab));
  const { motorDeckGap } = drive(v, g, 0, workshop);
  const shift = (delta: number) => {
    const step = clamp(
      delta,
      minimum - Math.min(front, rear),
      maximum - Math.max(front, rear),
    );
    change({
      clearance: mm(front + step),
      rearClearance: linked ? null : mm(rear + step),
    });
  };
  const reset = () =>
    change({
      clearance: platform(v.bodyStyle, v.modelScale, v.kiosk).vehicle!
        .clearance,
      rearClearance: null,
    });

  // Side elevation at zero travel. Hold the wheels on the ground.
  const scale = Math.min(
    234 / (g.diameter + v.wheelbase),
    60 / Math.max(g.diameter, pose.at(0), pose.at(-v.wheelbase)),
  );
  const radius = (g.diameter / 2) * scale;
  const x = (252 - v.wheelbase * scale) / 2,
    end = 252 - x;
  const y = (z: number) => 78 - z * scale;
  return (
    <details className="chassisHeight" open={expanded}>
      <summary>
        Chassis height{" "}
        <span>{linked ? front + " mm" : front + " / " + rear}</span>
        <ChevronDown />
      </summary>
      <div className="params">
        <svg viewBox="0 0 252 88" aria-hidden="true">
          <path d="M6 78H246" stroke="#94a7bb" />
          {[x, end].map((cx) => (
            <g key={cx}>
              <circle
                cx={cx}
                cy={78 - radius}
                r={radius}
                fill="#212b38"
                stroke="#708498"
              />
              <circle
                cx={cx}
                cy={78 - radius}
                r={radius * 0.64}
                fill="#10151b"
                stroke="#708498"
              />
              <circle cx={cx} cy={78 - radius} r="2" fill="#afc3d8" />
            </g>
          ))}
          <path
            d={`M${x} ${y(front)}L${end} ${y(rear)}`}
            stroke="#7ed5ce"
            strokeWidth={Math.max(1.5, (scale * v.thickness) / pose.cos)}
            transform={`translate(0 ${(-scale * v.thickness) / pose.cos / 2})`}
          />
          {[front, rear].map((height, i) => (
            <g key={i}>
              <path
                d={`M${i ? end : x} ${y(height)}V78h${i ? -5 : 5}`}
                stroke="currentColor"
              />
              <text
                x={i ? 244 : 8}
                y="13"
                textAnchor={i ? "end" : "start"}
                fill="currentColor"
              >
                {i ? "R" : "F"} {height}
              </text>
            </g>
          ))}
          <text x="126" y="13" textAnchor="middle" fill="#7ed5ce">
            {rake.toFixed(2)}°
          </text>
        </svg>
        <label className="heightLink">
          <input
            type="checkbox"
            checked={linked}
            onChange={() => change({ rearClearance: linked ? front : null })}
          />
          Link front and rear
        </label>
        <Slider
          label={linked ? title : "Front clearance"}
          unit="mm"
          min={minimum}
          max={maximum}
          step={0.001}
          value={front}
          onChange={(clearance) => change({ clearance })}
        />
        {!linked && (
          <Slider
            label="Rear clearance"
            unit="mm"
            min={minimum}
            max={maximum}
            step={0.001}
            value={rear}
            onChange={(rearClearance) => change({ rearClearance })}
          />
        )}
        <div className="heightSteps">
          <button
            disabled={Math.min(front, rear) <= minimum}
            onClick={() => shift(-0.5)}
          >
            −0.5 mm
          </button>
          <button onClick={reset} aria-label="Restore template height">
            Template
          </button>
          <button
            disabled={Math.max(front, rear) >= maximum}
            onClick={() => shift(0.5)}
          >
            +0.5 mm
          </button>
        </div>
        <small>
          Ground to deck underside at each axle. Positive rake raises the rear.
          The shell stays level.
        </small>
        <div className="heightReadings">
          <span>Chassis rake</span>
          <b>{rake.toFixed(2)}°</b>
          <span>Deck top{!linked && " · F / R"}</span>
          <b>
            {mm(pose.at(0))}
            {!linked && " / " + mm(pose.at(-v.wheelbase))} mm
          </b>
          <span>Lowest screw tip</span>
          <b className={tip <= 0 ? "warning" : ""}>{tip} mm</b>
          <span>Motor to deck</span>
          <b className={motorDeckGap < 0 ? "warning" : ""}>
            {motorDeckGap.toFixed(2)} mm
          </b>
        </div>
        {tip <= 0 && (
          <small className="warning">
            Screws reach the ground. Raise the deck or shorten the shank in
            Parts Designer.
          </small>
        )}
        {motorDeckGap < 0 && (
          <small className="warning">
            Motor extends below the deck top. Check the fit in Side view.
          </small>
        )}
      </div>
      {workshop.suspension === false && <RigidBrackets lab={lab} />}
    </details>
  );
}
