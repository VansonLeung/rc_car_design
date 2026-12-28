import { useEffect, useRef, useState } from "react";
import { Activity, Pause, Play, RotateCcw } from "lucide-react";
import { Controls, Slider, Metrics } from "./LabControls";
import { FitChecks } from "./FitChecks";
import { clamp, drive, servo, rad, download, type LabProps } from "./vehicle";
import { fmt } from "./model";

export const start = () => ({
  x: -4,
  y: 2.5,
  a: 0,
  vx: 0,
  vy: 0,
  yaw: 0,
  seconds: 0,
  distance: 0,
  peak: 0,
  starts: 0,
  reversals: 0,
  lastDirection: 0,
  turn: 0,
  power: 0,
});
type State = ReturnType<typeof start>;
const speed = (s: State) => Math.hypot(s.vx, s.vy);
// Track coordinates are in metres, clockwise positive with Y down.
function sideslip(s: State) {
  const forward = s.vx * Math.cos(s.a) + s.vy * Math.sin(s.a);
  const lateral = s.vy * Math.cos(s.a) - s.vx * Math.sin(s.a);
  return speed(s) < 0.03 ? 0 : Math.atan2(lateral, Math.abs(forward)) / rad;
}
const dt = 1 / 120;
export function step(s: State, lab: LabProps, keys: Set<string>, lost = false) {
  const { v, g, rows } = lab;
  const turn = lost
    ? 0
    : keys.has("ArrowLeft")
      ? 100
      : keys.has("ArrowRight")
        ? -100
        : lab.command;
  const power = lost
    ? 0
    : keys.has("ArrowDown")
      ? -40
      : keys.has("ArrowUp")
        ? 100
        : lab.throttle;
  s.turn += clamp(turn - s.turn, -420 * dt, 420 * dt);
  if (power && !s.power) s.starts++;
  if (power && s.lastDirection && Math.sign(power) !== s.lastDirection)
    s.reversals++;
  if (power) s.lastDirection = Math.sign(power);
  s.power = power;
  const steer = servo(v, g, s.turn, rows);
  const gear = drive(v, g, power, lab.workshop);
  if (steer.error || !steer.pose?.wheels || !gear.valid)
    return steer.error || gear.issue || "Check shaft offset";
  if (steer.pose.status !== "Clear")
    return "Front tyre touches a frame rail. Check the steering sweep.";
  const heading =
    ((steer.pose.wheels[0].angle + steer.pose.wheels[1].angle) * rad) / 2;
  const c = Math.cos(s.a),
    q = Math.sin(s.a);
  const forward = s.vx * c + s.vy * q,
    lateral = -s.vx * q + s.vy * c;
  const friction = v.grip * 9.81;
  const desired = v.kiosk
    ? clamp(gear.speed, -v.reverseLimit / 3.6, v.speedLimit / 3.6)
    : gear.speed;
  const maxAccel = v.kiosk
    ? Math.min(v.accelLimit, v.thrust / v.mass)
    : v.thrust / v.mass;
  const accel = lost
    ? clamp(-forward / dt, -v.lossBrake, v.lossBrake)
    : keys.has("Space")
      ? -forward / dt
      : power === 0
        ? -forward * 0.85
        : clamp((desired - forward) * 3, -maxAccel, maxAccel);
  const thrust = clamp(accel, -friction, friction);
  // Reduce lateral authority as rear drive consumes the available traction.
  const sideGrip = Math.sqrt(Math.max(0, friction ** 2 - (thrust * 0.92) ** 2));
  const lateralAccel = clamp(-lateral * 10, -sideGrip, sideGrip);
  const yawTarget =
    (-forward * Math.tan(clamp(heading, -1.4, 1.4))) / (v.wheelbase / 1000);
  const yawLimit = friction / Math.max(0.9, Math.abs(forward));
  s.yaw += (clamp(yawTarget, -yawLimit, yawLimit) - s.yaw) * dt * 9;
  s.vx += (c * thrust - q * lateralAccel) * dt;
  s.vy += (q * thrust + c * lateralAccel) * dt;
  s.a += s.yaw * dt;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.seconds += dt;
  s.distance += speed(s) * dt;
  s.peak = Math.max(speed(s), s.peak);
  if (Math.abs(s.x) > 7.75 || Math.abs(s.y) > 4.75)
    return "Track boundary reached. Reset to start again.";
}
function draw(
  ctx: CanvasRenderingContext2D,
  s: State,
  lab: LabProps,
  trail: number[][],
  course: string,
  follow: boolean,
) {
  const { v, g } = lab;
  const w = ctx.canvas.width,
    h = ctx.canvas.height,
    zoom = Math.min(w / 16, h / 10) * (follow ? 3.5 : 1);
  ctx.resetTransform();
  ctx.fillStyle = "#12181e";
  ctx.fillRect(0, 0, w, h);
  ctx.setTransform(
    zoom,
    0,
    0,
    zoom,
    w / 2 - (follow ? zoom * s.x : 0),
    h / 2 - (follow ? zoom * s.y : 0),
  );
  ctx.fillStyle = "#1b222a";
  ctx.fillRect(-9, -6, 18, 12);
  ctx.strokeStyle = "#29333e";
  ctx.lineWidth = 0.012;
  for (let i = -8; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(i, -5);
    ctx.lineTo(i, 5);
    ctx.moveTo(-8, i);
    ctx.lineTo(8, i);
    ctx.stroke();
  }
  ctx.strokeStyle = "#9ca8ae";
  ctx.lineWidth = 0.08;
  ctx.strokeRect(-7.8, -4.8, 15.6, 9.6);
  ctx.setLineDash([0.4, 0.4]);
  ctx.strokeStyle = "#e16a45";
  ctx.strokeRect(-7.8, -4.8, 15.6, 9.6);
  ctx.setLineDash([]);
  ctx.strokeStyle = "#54616f";
  ctx.lineWidth = 0.035;
  if (course === "Skidpad") {
    for (const r of [1.6, 3.4, 2.5]) {
      ctx.setLineDash(r === 2.5 ? [0.18, 0.24] : []);
      ctx.beginPath();
      ctx.ellipse(0, 0, r + 3, r, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    ctx.setLineDash([0.2, 0.2]);
    ctx.beginPath();
    ctx.moveTo(-7, 2.5);
    ctx.lineTo(7, 2.5);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  const cones =
    course === "Skidpad"
      ? Array.from({ length: 18 }, (_, i) => [
          4.6 * Math.cos((i * Math.PI) / 9),
          1.6 * Math.sin((i * Math.PI) / 9),
        ])
      : Array.from({ length: 6 }, (_, i) => [i * 1.7 - 2, 2.5]);
  for (const [x, y] of cones) {
    ctx.fillStyle = "#ee8650";
    ctx.beginPath();
    ctx.arc(x, y, 0.095, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#fee2cb";
    ctx.fillRect(x - 0.033, y - 0.033, 0.066, 0.066);
  }
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = (i + j) % 2 ? "#e9eceb" : "#303841";
      ctx.fillRect(-4.6 + j * 0.14, 1.66 + i * 0.14, 0.14, 0.14);
    }
  ctx.strokeStyle = "#56dfbe";
  ctx.lineWidth = 0.035;
  ctx.beginPath();
  trail.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  const length = (v.wheelbase + v.overhang * 2 + v.rearExtra) / 1000,
    width = v.bodyW / 1000;
  ctx.save();
  ctx.translate(s.x, s.y);
  if (speed(s) > 0.03) {
    ctx.strokeStyle = "#56dfbe";
    ctx.lineWidth = 0.019;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo((0.6 * s.vx) / speed(s), (0.6 * s.vy) / speed(s));
    ctx.stroke();
  }
  ctx.rotate(s.a);
  const wheels = servo(v, g, s.turn, lab.rows).pose?.wheels;
  ctx.fillStyle = "#070c11";
  for (const side of [-1, 1])
    for (const axle of v.tagGap
      ? [-1 - (2 * v.tagGap) / v.wheelbase, -1, 1]
      : [-1, 1]) {
      ctx.save();
      ctx.translate(
        (axle * v.wheelbase) / 2000,
        side * (axle < 0 ? v.track / 2000 : (g.pivot + g.offset) / 1000),
      );
      if (axle > 0)
        ctx.rotate(-(wheels?.[side === -1 ? 0 : 1]?.angle ?? 0) * rad);
      ctx.fillRect(
        -g.diameter / 2000,
        -g.width / 1600,
        g.diameter / 1000,
        g.width / 800,
      );
      ctx.restore();
    }
  ctx.globalAlpha = 0.86;
  ctx.fillStyle = v.paint;
  ctx.fillRect(-length / 2 - v.rearExtra / 2000, -width / 2, length, width);
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#293d50";
  ctx.fillRect(-length * 0.29, -width * 0.4, length * 0.51, width * 0.8);
  ctx.fillStyle = v.paint;
  ctx.fillRect(-length * 0.14, -width * 0.37, length * 0.19, width * 0.74);
  ctx.strokeStyle = "#f2f6ff";
  ctx.lineWidth = 0.018;
  ctx.beginPath();
  ctx.moveTo(length * 0.7, -0.08);
  ctx.lineTo(length * 0.7 + 0.12, 0);
  ctx.lineTo(length * 0.7, 0.08);
  ctx.stroke();
  ctx.restore();
}
const bindings: Record<string, string> = {
  KeyW: "ArrowUp",
  KeyS: "ArrowDown",
  KeyA: "ArrowLeft",
  KeyD: "ArrowRight",
  Space: "Space",
  ArrowUp: "ArrowUp",
  ArrowLeft: "ArrowLeft",
  ArrowDown: "ArrowDown",
  ArrowRight: "ArrowRight",
};
export function TestingLab({ lab }: { lab: LabProps }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    state = useRef(start()),
    pressed = useRef(new Set<string>()),
    trail = useRef<number[][]>([]),
    record = useRef<string[]>([]);
  const [lost, setLost] = useState(false);
  const lossAt = useRef(0);
  const [inspection, setInspection] = useState<string[]>([]);
  const checklist = [
    "Wheel and drivetrain play",
    "Shell supports and retainers",
    "Power and sensor connectors",
    "Battery and motor condition",
  ];
  const [running, run] = useState(false),
    [course, track] = useState("Skidpad"),
    [follow, setFollow] = useState(false),
    [error, warn] = useState(""),
    [snapshot, report] = useState(start());
  const current = useRef(lab);
  current.current = lab;
  function reset() {
    run(false);
    setLost(false);
    setInspection([]);
    warn("");
    state.current = start();
    report(start());
    trail.current = [];
    record.current = [];
    pressed.current.clear();
  }
  function save() {
    download(
      "drive.csv",
      [
        "seconds,x_m,y_m,speed_kmh,yaw_deg_s,steering_pct,throttle_pct,sideslip_deg",
        ...record.current,
      ].join("\n"),
      "text/csv",
    );
  }
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        !running ||
        !bindings[e.code] ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        document.querySelector("dialog[open]")
      )
        return;
      e.preventDefault();
      pressed.current.add(bindings[e.code]);
    };
    const up = (e: KeyboardEvent) => pressed.current.delete(bindings[e.code]);
    const blur = () => {
      pressed.current.clear();
      run(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      pressed.current.clear();
    };
  }, [running]);
  useEffect(() => {
    const ctx = canvas.current!.getContext("2d")!;
    let handle = 0,
      last = performance.now(),
      lag = 0;
    const frame = (now: number) => {
      const s = state.current;
      if (running && document.querySelector("dialog[open]")) {
        run(false);
        return;
      }
      lag += Math.min(0.05, (now - last) / 1000);
      last = now;
      while (running && lag >= dt) {
        const issue = step(
          s,
          current.current,
          pressed.current,
          lost && current.current.v.kiosk,
        );
        lag -= dt;
        if (issue) {
          warn(issue);
          run(false);
          break;
        }
        if (Math.floor(s.seconds * 20) > record.current.length) {
          trail.current.push([s.x, s.y]);
          if (trail.current.length > 1200) trail.current.shift();
          record.current.push(
            [
              s.seconds,
              s.x,
              s.y,
              speed(s) * 3.6,
              s.yaw / rad,
              s.turn,
              s.power,
              sideslip(s),
            ]
              .map((x) => fmt(x, 4))
              .join(","),
          );
        }
      }
      draw(ctx, s, current.current, trail.current, course, follow);
      if (running) {
        report({ ...s });
        handle = requestAnimationFrame(frame);
      }
    };
    frame(last);
    return () => cancelAnimationFrame(handle);
  }, [running, course, lab.v, lab.g, lab.rows, follow, lost]);
  useEffect(() => {
    if (!running)
      draw(
        canvas.current!.getContext("2d")!,
        {
          ...state.current,
          turn: state.current.seconds > 0 ? state.current.turn : lab.command,
        },
        current.current,
        trail.current,
        course,
        follow,
      );
  }, [snapshot, lab.command, running, course, follow]);
  const steering = servo(
    lab.v,
    lab.g,
    running || snapshot.seconds > 0 ? snapshot.turn : lab.command,
    lab.rows,
  );
  const wheels = !steering.error ? steering.pose?.wheels : undefined;
  return (
    <main>
      <Controls
        lab={lab}
        title="Test conditions"
        groups={
          lab.v.kiosk
            ? [
                [
                  "Kiosk limits",
                  ["speedLimit", "reverseLimit", "accelLimit", "lossBrake"],
                ],
                ["Vehicle & surface", ["mass", "grip", "thrust"]],
              ]
            : [["Vehicle & surface", ["mass", "grip", "thrust"]]]
        }
      >
        {lab.v.kiosk && (
          <div className="presetControls">
            <button
              aria-pressed={lost}
              onClick={() => {
                if (!lost) lossAt.current = state.current.distance;
                setLost(!lost);
                pressed.current.clear();
                lab.setThrottle(0);
                lab.setCommand(0);
              }}
            >
              {lost ? "Restore radio" : "Simulate radio loss"}
            </button>
            <small className={lost ? "warning" : ""}>
              {lost
                ? "Signal lost · neutral steering and braking"
                : "Simulated limits only. Configure the real ESC and receiver separately."}
            </small>
            {lost && (
              <small>
                {speed(snapshot) < 0.01 ? "Stopped" : "Braking"} ·{" "}
                {(snapshot.distance - lossAt.current).toFixed(2)} m since signal
                loss
              </small>
            )}
            <details className="inspection">
              <summary>Service checks</summary>
              <small>
                {snapshot.starts} throttle starts · {snapshot.reversals}{" "}
                direction changes · {snapshot.distance.toFixed(1)} m simulated
              </small>
              <small>
                Check the physical car separately. Simulation does not estimate
                wear or temperature.
              </small>
              {checklist.map((item) => (
                <label key={item}>
                  <input
                    type="checkbox"
                    checked={inspection.includes(item)}
                    onChange={(e) =>
                      setInspection(
                        e.target.checked
                          ? [...inspection, item]
                          : inspection.filter((i) => i !== item),
                      )
                    }
                  />
                  {item}
                </label>
              ))}
              <button
                onClick={() =>
                  download(
                    "kiosk-inspection.json",
                    JSON.stringify(
                      {
                        body: lab.v.bodyStyle,
                        scale: lab.v.modelScale,
                        motor: lab.v.motorCode,
                        simulated: {
                          distanceMetres: snapshot.distance,
                          starts: snapshot.starts,
                          reversals: snapshot.reversals,
                        },
                        manualChecks: checklist.map((item) => ({
                          item,
                          checked: inspection.includes(item),
                        })),
                      },
                      null,
                      2,
                    ),
                    "application/json",
                  )
                }
              >
                Download inspection
              </button>
            </details>
          </div>
        )}
        <div className="manual">
          <Slider
            label="Test steering"
            min={-100}
            max={100}
            step={1}
            unit="%"
            value={lab.command}
            onChange={lab.setCommand}
          />
          <Slider
            label="Test throttle"
            min={-100}
            max={100}
            step={1}
            unit="%"
            value={lab.throttle}
            onChange={lab.setThrottle}
          />
          <button
            onClick={() => {
              lab.setCommand(0);
              lab.setThrottle(0);
            }}
          >
            Release controls
          </button>
        </div>
      </Controls>
      <section className="workspace">
        <div className="card">
          <h2>
            <Activity />
            Driving test
            <span className="spacer" />
            <select
              aria-label="Course"
              value={course}
              onChange={(e) => {
                reset();
                track(e.target.value);
              }}
            >
              <option>Skidpad</option>
              <option>Slalom</option>
            </select>
          </h2>
          <canvas
            aria-label="Driving course"
            width="1440"
            height="900"
            className="track"
            ref={canvas}
          />
          <div className="exportParts">
            <button
              className="primary"
              onClick={() => {
                warn("");
                run(!running);
              }}
            >
              {running ? <Pause /> : <Play />}
              {running ? "Pause" : "Start test"}
            </button>
            <button onClick={reset}>
              <RotateCcw />
              Reset
            </button>
            <button aria-pressed={follow} onClick={() => setFollow(!follow)}>
              {follow ? "Full course" : "Follow car"}
            </button>
            <button disabled={!record.current.length} onClick={save}>
              Telemetry CSV
            </button>
          </div>
          {error && <div className="errorBox">{error}</div>}
          <div className="pad">
            {[
              ["ArrowLeft", "Left"],
              ["ArrowUp", "Power"],
              ["Space", "Brake"],
              ["ArrowDown", "Reverse"],
              ["ArrowRight", "Right"],
            ].map(([key, label]) => (
              <button
                key={key}
                disabled={!running}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  pressed.current.add(key);
                }}
                onLostPointerCapture={() => pressed.current.delete(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <Metrics
            items={[
              ["Speed", speed(snapshot) * 3.6, "km/h"],
              ["Distance", snapshot.distance, "m"],
              ["Elapsed", snapshot.seconds, "s"],
              ["Peak", snapshot.peak * 3.6, "km/h"],
            ]}
          />
          <Metrics
            items={[
              ["Sideslip", sideslip(snapshot), "°"],
              ["Left wheel", wheels?.[0].angle, "°"],
              ["Right wheel", wheels?.[1].angle, "°"],
              ["Rail gap", wheels ? steering.pose?.gap : undefined, "mm"],
            ]}
          />
          <p className="testHint">
            16 × 10 m · 1 m grid. The white arrow shows heading. The mint line
            shows travel direction. Start the test, then hold WASD or arrow
            keys. Space brakes. Releasing a key returns to the slider setting.
            Cones are markers. The course uses a simplified rear-drive model
            with limited tyre grip.
          </p>
        </div>
        <FitChecks lab={lab} />
      </section>
    </main>
  );
}
