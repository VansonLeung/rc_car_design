import { useState } from "react";
import { Gauge, Orbit, Activity } from "lucide-react";
import { colour, fmt } from "./model";
import { Controls, Command, Metrics, Slider } from "./LabControls";
import { drive, servo, type LabProps } from "./vehicle";

export function ServoLab({ lab }: { lab: LabProps }) {
  const { g, v, rows, command, id } = lab,
    s = servo(v, g, command, rows);
  const sw = Array.from({ length: 101 }, (_, i) =>
    servo(v, g, 2 * i - 100, rows),
  );
  const poses = s.pose?.wheels ?? s.pose?.preview;
  const top = Math.max(
    45,
    g.diameter * 0.6,
    g.rackY + 10,
    v.servoY + Math.max(v.horn, v.servoD / 2) + 8,
  );
  const lower = Math.max(
    70,
    g.diameter * 0.6,
    -g.rackY + 10,
    -v.servoY + Math.max(v.horn, v.servoD / 2) + 8,
  );
  const radius = Math.max(
    104,
    (top + lower) / 1.22,
    g.pivot + Math.abs(g.offset) + Math.max(g.diameter, g.width) * 0.65,
    Math.abs(v.servoX) + Math.max(v.servoW, v.horn + 6),
    Math.abs(s.rack) + g.rack + 8,
  );
  const max = Math.max(
    ...sw.map((a) => Math.abs(a.rack)),
    Math.abs(g.low),
    g.high,
    1,
  );
  const linkY = g.rackY;
  const hit = sw.filter((a) => a.error);
  const shade = colour[id];
  return (
    <main>
      <Controls
        lab={lab}
        title="Steering servo"
        groups={[
          ["Horn & linkage", ["horn", "link", "trim", "lock"]],
          ["Mount position", ["servoX", "servoY"]],
          ["Servo case", ["servoW", "servoD", "servoH"]],
        ]}
      >
        <div className="sideAction">
          <button
            disabled={g.rackY - v.horn < -120 || g.rackY - v.horn > 40}
            onClick={() =>
              lab.change({ servoX: -v.link, servoY: g.rackY - v.horn, trim: 0 })
            }
          >
            Align at neutral
          </button>
        </div>
      </Controls>
      <section className="workspace">
        <div className="card">
          <h2>
            <Orbit />
            Horn &amp; rack <span className="spacer" />
            <small>Top view · mm</small>
          </h2>
          <svg
            className="blueprint"
            viewBox={`${-radius} ${-(1.22 * radius + top - lower) / 2} ${2 * radius} ${1.22 * radius}`}
            aria-label="Servo horn and drag link"
          >
            <g transform="scale(1 -1)">
              <path
                d="M-300 0H300M0 -200V200"
                stroke="#546575"
                strokeWidth=".24"
                strokeDasharray="2 2"
              />
              {poses?.map((w, i) => {
                const x = (i ? 1 : -1) * g.pivot;
                return (
                  <g key={i}>
                    <g transform={`translate(${w.centre}) rotate(${w.angle})`}>
                      <rect
                        width={g.width}
                        height={g.diameter}
                        x={-g.width / 2}
                        y={-g.diameter / 2}
                        rx="3"
                        fill="#222d37"
                        stroke="#8495a6"
                        strokeWidth=".5"
                      />
                      {[-0.24, 0, 0.24].map((n) => (
                        <path
                          key={n}
                          d={`M${n * g.width} ${-g.diameter / 2}v${g.diameter}`}
                          stroke="#0d1014"
                          strokeWidth=".85"
                        />
                      ))}
                    </g>
                    <path
                      d={`M${w.centre}L${x} 0L${w.hole}`}
                      fill="none"
                      stroke={shade}
                      strokeLinejoin="round"
                      strokeWidth="4"
                    />
                    <path
                      d={`M${w.rodEnd ?? w.hole}L${s.rackPosition + (i ? 1 : -1) * g.rack} ${linkY}`}
                      stroke="#9caab6"
                      strokeWidth="2.2"
                    />
                    <circle
                      cx={x}
                      cy={0}
                      r="2.8"
                      fill="#12181d"
                      stroke={shade}
                    />
                    <circle
                      cx={w.hole[0]}
                      cy={w.hole[1]}
                      r="2"
                      fill="#34434f"
                    />
                  </g>
                );
              })}
              <rect
                x={v.servoX - v.servoW / 4}
                y={v.servoY - v.servoD / 2}
                width={v.servoW}
                height={v.servoD}
                rx="1.6"
                fill="#233e55"
                stroke="#6caedb"
                strokeWidth=".5"
              />
              <path
                d={`M${g.low} ${linkY}H${g.high}`}
                stroke="#6adfb8"
                strokeWidth="9"
                opacity=".2"
              />
              <path
                d={`M${s.rackPosition - g.rack} ${linkY}h${2 * g.rack}`}
                stroke={s.error ? "#f78472" : shade}
                strokeWidth="5"
                strokeLinecap="round"
              />
              <polyline
                points={sw.map((p) => p.x + "," + p.y).join(" ")}
                stroke="#84cee6"
                strokeDasharray="1.8 1"
                strokeWidth=".6"
                fill="none"
              />
              <path
                d={`M${v.servoX} ${v.servoY}L${s.x} ${s.y}`}
                stroke="#58b6fa"
                strokeLinecap="round"
                strokeWidth="5"
              />
              <path
                d={`M${s.x} ${s.y}L${s.rack} ${s.tipY}`}
                stroke={s.error ? "#f78472" : "#e2e6eb"}
                strokeDasharray={s.error ? "2 1" : undefined}
                strokeWidth="2.6"
              />
              {s.error && (
                <path
                  d={`M${s.rack} ${s.tipY}L${s.rackPosition} ${linkY}`}
                  stroke="#ff5959"
                  strokeWidth="1.7"
                  strokeDasharray="1 1"
                />
              )}
              {[
                [s.x, s.y],
                [s.rackPosition, linkY],
                [v.servoX, v.servoY],
              ].map(([x, y], i) => (
                <circle
                  key={i}
                  cx={x}
                  cy={y}
                  r="2"
                  fill="#101820"
                  stroke="#b9d1dc"
                  strokeWidth=".6"
                />
              ))}
            </g>
          </svg>
          <Command lab={lab} />
          <Metrics
            items={[
              ["Horn angle", v.trim + (command * v.lock) / 100, "°"],
              ["Rack demand", s.reachable ? s.rack : undefined, "mm"],
              ["Left", !s.error ? s.pose?.wheels[0].angle : undefined, "°"],
              ["Right", !s.error ? s.pose?.wheels[1].angle : undefined, "°"],
            ]}
          />
          {s.error && <p className="errorBox">{s.error}</p>}
        </div>
        <div className="card labBelow">
          <h2>
            <Activity />
            Rack response <span className="spacer" />
            <small>{101 - hit.length} / 101 commands reachable</small>
          </h2>
          <svg
            viewBox="0 0 620 131"
            className="response"
            aria-label="Rack demand over servo input"
          >
            {[-1, 0, 1].map((i) => (
              <g key={i}>
                <path d={`M50 ${58 - 46 * i}h540`} stroke="#384351" />
                <text x="44" y={62 - 46 * i} textAnchor="end">
                  {fmt(max * i, 1)}
                </text>
                <text x={320 + i * 270} y="124" textAnchor="middle">
                  {i * 100}%
                </text>
              </g>
            ))}
            {sw.map((p, i) => (
              <circle
                key={i}
                cx={50 + i * 5.4}
                cy={58 - (46 * p.rack) / max}
                r="2.25"
                fill={p.error ? "#ff7867" : "#6adfb8"}
              />
            ))}
            <circle
              cx={320 + command * 2.7}
              cy={58 - (46 * s.rack) / max}
              r="5"
              stroke="white"
              fill={shade}
            />
          </svg>
          <p>
            Green points are reachable. Red indicates a blocked link or a travel
            limit. The blue arc traces the horn tip. Neutral alignment places
            the shaft so the rack centres at zero input.
          </p>
        </div>
      </section>
    </main>
  );
}

function Gear({
  teeth,
  module,
  x,
  y,
  tint,
  rate,
}: {
  teeth: number;
  module: number;
  x: number;
  y: number;
  tint: string;
  rate: number;
}) {
  const r = (teeth * module) / 2;
  const points = Array.from({ length: teeth * 4 }, (_, i) => {
    const t = ((i - 1.5) * Math.PI) / (teeth * 2),
      rad = r + (i % 4 === 1 || i % 4 === 2 ? 0.92 : -1) * module;
    return rad * Math.cos(t) + "," + rad * Math.sin(t);
  });
  return (
    <g transform={`translate(${x} ${y})`}>
      <g>
        {rate !== 0 && (
          <animateTransform
            attributeName="transform"
            type="rotate"
            from="0"
            to={rate > 0 ? "360" : "-360"}
            dur={Math.abs(1 / rate) + "s"}
            repeatCount="indefinite"
          />
        )}
        <polygon
          points={points.join(" ")}
          fill={tint}
          stroke="#10161b"
          strokeWidth=".13"
        />
        <circle r={r * 0.78} fill="#1c2630" />
        {Array.from({ length: 6 }, (_, i) => (
          <g key={i} transform={`rotate(${i * 60})`}>
            <path
              d={`M0 0H${r * 0.83}`}
              stroke={tint}
              strokeWidth={r * 0.105}
            />
          </g>
        ))}
        <circle r={r * 0.31} fill={tint} />
        <circle r={r * 0.14} fill="#0a0e14" />
        <circle
          r={r}
          stroke="white"
          strokeOpacity=".55"
          strokeDasharray=".8 .7"
          strokeWidth=".12"
          fill="none"
        />
      </g>
    </g>
  );
}
export function MotorLab({ lab }: { lab: LabProps }) {
  const { v, g, throttle, setThrottle } = lab;
  const d = drive(v, g, throttle),
    r = (v.spur * v.module) / 2,
    pr = (v.pinion * v.module) / 2;
  const [spin, play] = useState(true);
  const rate = spin ? throttle / 100 : 0;
  const envelope = Math.max(v.motorD / 2, pr + v.module);
  const left = Math.min(-r - v.module, d.separation - envelope),
    right = Math.max(r + v.module, d.separation + envelope);
  const top = Math.min(-r - v.module, -v.motorZ - envelope),
    bottom = Math.max(r + v.module, -v.motorZ + envelope);
  const w = Math.max(
    65,
    right - left + 7,
    bottom - top + 9,
    v.motorL + 13,
    v.motorD + 10,
  );
  const x = -(left + right) / 2,
    y = -(top + bottom) / 2 - w * 0.07;
  return (
    <main>
      <Controls
        lab={lab}
        title="Electric drive"
        groups={[
          [
            "Power & reduction",
            ["kv", "volts", "pinion", "spur", "module", "reduction"],
          ],
          ["Motor envelope", ["motorD", "motorL", "motorZ"]],
        ]}
      />
      <section className="workspace">
        <div className="card">
          <h2>
            <Gauge />
            Rear drive <span className="spacer" />
            <button onClick={() => play(!spin)}>
              {spin ? "Pause gears" : "Run gears"}
            </button>
          </h2>
          <svg
            className="blueprint"
            viewBox={`${-w * 1.16} ${-w * 0.63} ${2.32 * w} ${w * 1.26}`}
          >
            <g transform={`translate(${-w * 0.55} 0)`}>
              <rect
                x={-v.motorL / 2}
                y={-v.motorD / 2}
                width={v.motorL}
                height={v.motorD}
                fill="#22303e"
                rx="2"
                stroke="#879bad"
                strokeWidth=".35"
              />
              {Array.from({ length: 10 }, (_, i) => (
                <rect
                  key={i}
                  x={v.motorL * (-0.37 + i * 0.08)}
                  width={v.motorL * 0.042}
                  y={-v.motorD * 0.51}
                  height={v.motorD * 1.02}
                  fill="#4e6476"
                  rx=".5"
                />
              ))}
              <rect x={v.motorL / 2} width="8" y="-1" height="2" fill="#aaa" />
              <rect
                x={-v.motorL * 0.42}
                width={v.motorL * 0.84}
                height={w * 0.114}
                y={-w * 0.057}
                fill="#0f151c"
              />
              <text
                fill="#fc985b"
                y={w * 0.021}
                fontSize={Math.min(w * 0.059, v.motorL * 0.13)}
                textAnchor="middle"
              >
                {v.kv} Kv
              </text>
              <text
                y={w * 0.52}
                fill="#bdccda"
                fontSize={w * 0.045}
                textAnchor="middle"
              >
                Ø{v.motorD} × {v.motorL} mm
              </text>
            </g>
            <g transform={`translate(${w * 0.51} 0)`}>
              <circle
                cx={x + d.separation}
                cy={y - v.motorZ}
                r={v.motorD / 2}
                stroke="#607384"
                strokeWidth=".3"
                fill="#24303c"
              />
              <Gear
                teeth={v.spur}
                module={v.module}
                x={x}
                y={y}
                tint="#81a0bc"
                rate={(-rate * v.pinion) / v.spur}
              />
              <Gear
                teeth={v.pinion}
                module={v.module}
                x={x + d.separation}
                y={y - v.motorZ}
                tint="#ff985c"
                rate={rate}
              />
              <path
                d={`M${x} ${y}l${d.separation} ${-v.motorZ}`}
                stroke="#fff"
                strokeWidth=".22"
                strokeDasharray=".7 .7"
              />
              <text
                y={w * 0.52}
                fill="#bdccda"
                fontSize={w * 0.045}
                textAnchor="middle"
              >
                {v.pinion}T → {v.spur}T · m{v.module}
              </text>
            </g>
          </svg>
          <div className="labBar">
            <Slider
              label="Throttle"
              min={0}
              max={100}
              step={1}
              value={throttle}
              unit="%"
              onChange={setThrottle}
            />
            <button onClick={() => setThrottle(0)}>Cut power</button>
          </div>
          <Metrics
            items={[
              ["Motor", Math.round(d.rpm).toLocaleString(), "rpm"],
              ["Total ratio", d.ratio, "∶1"],
              ["Centres", d.centres, "mm"],
              ["No-load speed", d.valid ? d.speed * 3.6 : undefined, "km/h"],
            ]}
          />
        </div>
        <div className="card labBelow">
          <h2>Motor mounting &amp; gearing</h2>
          <Metrics
            items={[
              ["Pinion pitch Ø", 2 * pr, "mm"],
              ["Spur pitch Ø", 2 * r, "mm"],
              ["Forward offset", d.valid ? d.separation : undefined, "mm"],
              [
                "Wheel speed",
                d.valid ? Math.round(d.rpm / d.ratio).toString() : undefined,
                "rpm",
              ],
            ]}
          />
          {!d.valid && (
            <p className="errorBox">
              The shaft height exceeds the available gear centre distance.
            </p>
          )}
          <p>
            Side view of the motor can and a slowed pitch diagram. The axle
            drives through a separate final reduction. No-load speed assumes
            linear throttle, nominal voltage and {g.diameter} mm tyres. Tooth
            outlines are illustrative.
          </p>
        </div>
      </section>
    </main>
  );
}
