import { referenceVehicle } from "./scaling";
import {
  bodyLength,
  tail,
  formulaSection,
  wingSpan,
  rearWingSpan,
} from "./formula";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Activity, Pause, Play, RotateCcw } from "lucide-react";
import { Controls, Slider, Metrics, VehicleField } from "./LabControls";
import { FitChecks } from "./FitChecks";
import {
  clamp,
  defaults,
  drive,
  hardwareScale,
  servo,
  rad,
  download,
  type LabProps,
} from "./vehicle";
import { fmt } from "./model";

import {
  courseFit,
  footprint,
  makeCourse,
  newLap,
  paintCourse,
  practiceCourses,
  racingCourses,
  recommendCourse,
  trackWidths,
  updateLap,
  type Course,
} from "./course";
const Onboard = lazy(() => import("./Onboard"));
const cameraSettings = [
  "cameraPitch",
  "cameraYaw",
  "cameraRoll",
  "cameraFov",
] as const;

export const start = (course = makeCourse("Skidpad", 16)) => ({
  course,
  ...course.start,
  lap: newLap(),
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
  updateLap(s.lap, s.course, s.x, s.y, s.seconds);
  if (
    Math.abs(s.x) > 7.75 * s.course.scale ||
    Math.abs(s.y) > 4.75 * s.course.scale
  )
    return "Track boundary reached. Reset to start again.";
}
function draw(
  ctx: CanvasRenderingContext2D,
  s: State,
  lab: LabProps,
  trail: number[][],
  course: Course,
  follow: boolean,
  minimap: boolean,
) {
  const { v, g } = lab;
  const w = ctx.canvas.width,
    h = ctx.canvas.height,
    scale = course.scale,
    length = bodyLength(v) / 1000,
    zoom =
      Math.min(w / 16, h / 10) /
      (follow ? clamp(length * 0.8, scale / 8, scale / 2) : scale);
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
  ctx.save();
  ctx.scale(scale, scale);
  paintCourse(ctx, course);
  for (const [x, y] of course.cones) {
    ctx.fillStyle = "#ee8650";
    ctx.beginPath();
    ctx.arc(x, y, 0.095, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#fee2cb";
    ctx.fillRect(x - 0.033, y - 0.033, 0.066, 0.066);
  }
  ctx.restore();
  ctx.strokeStyle = "#56dfbe";
  ctx.lineWidth = (minimap ? 0.11 : 0.035) * scale;
  ctx.beginPath();
  trail.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  const width = v.bodyW / 1000;
  ctx.save();
  ctx.translate(s.x, s.y);
  if (minimap) {
    ctx.scale(scale, scale);
    ctx.rotate(s.a);
    ctx.beginPath();
    ctx.moveTo(0.87, 0);
    ctx.lineTo(-0.52, -0.5);
    ctx.lineTo(-0.32, 0);
    ctx.lineTo(-0.52, 0.5);
    ctx.closePath();
    ctx.fillStyle = "#80ffe0";
    ctx.fill();
    ctx.strokeStyle = "#08161c";
    ctx.lineWidth = 0.09;
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (!follow && length < 0.32 * scale) {
    ctx.beginPath();
    ctx.arc(0, 0, 0.27 * scale, 0, Math.PI * 2);
    ctx.strokeStyle = "#80ffe0";
    ctx.lineWidth = 0.025 * scale;
    ctx.stroke();
  }
  if (speed(s) > 0.03) {
    ctx.strokeStyle = "#56dfbe";
    ctx.lineWidth = 0.019 * scale;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(
      (0.6 * scale * s.vx) / speed(s),
      (0.6 * scale * s.vy) / speed(s),
    );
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
  if (v.bodyStyle === "Formula 1") {
    ctx.save();
    const ref = referenceVehicle(v),
      factor = hardwareScale(v) / 1000;
    ctx.scale(factor, factor);
    ctx.translate(ref.wheelbase / 2, 0);
    ctx.fillStyle = v.paint;
    ctx.beginPath();
    for (const sign of [-1, 1])
      for (let j = 0; j <= 60; j++) {
        const y =
          ref.overhang - (bodyLength(ref) * (sign === 1 ? j : 60 - j)) / 60;
        ctx.lineTo(y, sign * formulaSection(ref, y).width);
      }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#10161e";
    ctx.beginPath();
    ctx.ellipse((-ref.wheelbase * v.cabin) / 100, 0, 29, 19, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = v.formulaAccent;
    ctx.fillRect(ref.overhang - 16, -wingSpan(ref) / 2, 16, wingSpan(ref));
    ctx.fillRect(
      -ref.wheelbase - tail(ref),
      -rearWingSpan(ref) / 2,
      22,
      rearWingSpan(ref),
    );
    ctx.restore();
  } else {
    ctx.globalAlpha = 0.86;
    ctx.fillStyle = v.paint;
    ctx.fillRect(
      -length / 2 - (tail(v) - v.overhang) / 2000,
      -width / 2,
      length,
      width,
    );
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#293d50";
    ctx.fillRect(-length * 0.29, -width * 0.4, length * 0.51, width * 0.8);
    ctx.fillStyle = v.paint;
    ctx.fillRect(-length * 0.14, -width * 0.37, length * 0.19, width * 0.74);
  }
  ctx.strokeStyle = "#f2f6ff";
  ctx.translate(length * 0.54, 0);
  ctx.scale(follow ? length * 2 : scale, follow ? length * 2 : scale);
  ctx.lineWidth = 0.026;
  ctx.beginPath();
  ctx.moveTo(0.06, -0.08);
  ctx.lineTo(0.18, 0);
  ctx.lineTo(0.06, 0.08);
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
  const [layout, setLayout] = useState(() => recommendCourse(lab));
  const [fixedWidth, setFixedWidth] = useState(0);
  // Keep the floor still if the driver changes grip or a kiosk limit mid-run.
  const [runWidth, setRunWidth] = useState(0);
  const fit = useMemo(
    () => courseFit(lab, layout),
    [lab.v, lab.g, lab.rows, lab.workshop, layout],
  );
  const width = fixedWidth || runWidth || fit.recommended;
  const course = useMemo(() => makeCourse(layout, width), [layout, width]);
  const cornerSpeed = Math.sqrt(lab.v.grip * 9.81 * fit.radius * course.scale);
  const canvas = useRef<HTMLCanvasElement>(null),
    state = useRef(start(course)),
    pressed = useRef(new Set<string>()),
    trail = useRef<number[][]>([]),
    record = useRef<string[]>([]);
  const [onboard, setOnboard] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [cameraIndex, chooseCamera] = useState(0);
  const cameras = lab.workshop.placements.filter(
    (p) => (lab.workshop.library[p.part]?.template ?? p.part) === "camera",
  );
  const cameraCount = Number(lab.v.kiosk) + cameras.length;
  const fpv = onboard && cameraCount > 0;
  const camera = cameras[cameraIndex - Number(lab.v.kiosk)];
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
    [follow, setFollow] = useState(false),
    [error, warn] = useState(""),
    [snapshot, report] = useState(() => start(course));
  const current = useRef(lab);
  current.current = lab;
  useEffect(() => {
    state.current = start(course);
    report({ ...state.current, lap: { ...state.current.lap } });
  }, [course]);
  function reset() {
    setRunWidth(0);
    run(false);
    setLost(false);
    setInspection([]);
    warn("");
    state.current = start(course);
    report({ ...state.current, lap: { ...state.current.lap } });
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
      draw(ctx, s, current.current, trail.current, course, follow, fpv);
      if (running) {
        report({ ...s, lap: { ...s.lap } });
        handle = requestAnimationFrame(frame);
      }
    };
    frame(last);
    return () => cancelAnimationFrame(handle);
  }, [running, course, follow, lost, fpv]);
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
        fpv,
      );
  }, [
    snapshot,
    lab.command,
    lab.v,
    lab.g,
    lab.rows,
    running,
    course,
    follow,
    fpv,
  ]);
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
        resetFields={cameraCount ? [...cameraSettings] : []}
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
        {fpv && (
          <div className="presetControls cameraSettings">
            <strong>Onboard camera</strong>
            {cameraCount > 1 && (
              <label>
                Camera position
                <select
                  value={cameraIndex}
                  onChange={(e) => chooseCamera(+e.target.value)}
                >
                  {lab.v.kiosk && <option value={0}>Roof camera</option>}
                  {cameras.map((p, i) => (
                    <option key={p.id} value={i + Number(lab.v.kiosk)}>
                      {i + 1} ·{" "}
                      {lab.workshop.library[p.part]?.name ?? "Added camera"}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {cameraSettings.map((k) => (
              <VehicleField key={k} field={k} lab={lab} />
            ))}
            <small>
              Negative pitch looks down. Positive yaw looks right. The field of
              view is measured horizontally.
            </small>
            <button
              onClick={() =>
                lab.change(
                  Object.fromEntries(
                    cameraSettings.map((k) => [k, defaults[k]]),
                  ),
                )
              }
            >
              Reset camera angles
            </button>
          </div>
        )}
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
          <h2 className="coursePicker">
            <Activity />
            Driving test
            <span className="spacer" />
            <select
              aria-label="Course"
              value={layout}
              onChange={(e) => {
                reset();
                setLayout(e.target.value);
              }}
            >
              <optgroup label="Race circuits">
                {racingCourses.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </optgroup>
              <optgroup label="Practice">
                {practiceCourses.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </optgroup>
            </select>
            <select
              aria-label="Track size"
              value={fixedWidth}
              onChange={(e) => {
                reset();
                setFixedWidth(+e.target.value);
              }}
            >
              <option value={0}>
                Auto · {footprint(fixedWidth ? fit.recommended : width)}
              </option>
              {trackWidths.map((w) => (
                <option key={w} value={w}>
                  {footprint(w)}
                </option>
              ))}
            </select>
          </h2>
          <div className="courseInfo">
            {course.path && (
              <>
                <span>
                  <b>{(course.path.length * course.scale).toFixed(1)} m</b> lap
                </span>
                <span>
                  <b>{(course.circuit.lane * course.scale).toFixed(2)} m</b>{" "}
                  lane
                </span>
                <span>
                  Tightest bend{" "}
                  <b>
                    ≈ {(Math.min(fit.speed, cornerSpeed) * 3.6).toFixed(1)} km/h
                  </b>
                </span>
              </>
            )}
            <span>
              Est. top speed <b>{(3.6 * fit.speed).toFixed(1)} km/h</b>
            </span>
            <span className="courseTip">
              {course.circuit?.hint ??
                (layout === "Slalom"
                  ? "Weave between the cones."
                  : "Hold a steady radius around the oval.")}
            </span>
            {width < fit.minWidth && (
              <strong className="warning">
                {Number.isFinite(fit.minWidth)
                  ? "Tight fit for this car. Try a larger floor."
                  : "Check steering travel in both directions."}
              </strong>
            )}
            {!fixedWidth && !!runWidth && runWidth !== fit.recommended && (
              <span>Reset to resize to {footprint(fit.recommended)}.</span>
            )}
          </div>
          <div className={fpv ? "track onboardTrack" : "track"}>
            {fpv && (
              <Suspense
                fallback={<div className="labWait">Loading camera…</div>}
              >
                <Onboard
                  lab={lab}
                  course={course}
                  pose={snapshot}
                  mount={camera}
                  unavailable={() => {
                    setOnboard(false);
                    setCameraError(true);
                  }}
                />
                <div className="cameraHud">
                  FPV <b>{(speed(snapshot) * 3.6).toFixed(1)} km/h</b>
                </div>
              </Suspense>
            )}
            <canvas
              aria-label="Driving course"
              width="1440"
              height="900"
              className="courseMap"
              ref={canvas}
            />
            {course.path && (
              <div className="lapHud" data-invalid={snapshot.lap.invalid}>
                <b>
                  {snapshot.lap.offTrack
                    ? "Off track"
                    : snapshot.lap.invalid
                      ? "Lap invalid"
                      : snapshot.lap.started
                        ? "Lap " + (snapshot.lap.laps + 1)
                        : "Grid"}
                </b>
                <span>
                  {snapshot.lap.started
                    ? (snapshot.seconds - snapshot.lap.started).toFixed(2) +
                      " s"
                    : "Cross the line"}
                </span>
                {snapshot.lap.last > 0 && (
                  <span>Last {snapshot.lap.last.toFixed(2)} s</span>
                )}
                {snapshot.lap.best > 0 && (
                  <span>Best {snapshot.lap.best.toFixed(2)} s</span>
                )}
              </div>
            )}
          </div>
          <div className="exportParts">
            <button
              className="primary"
              onClick={() => {
                warn("");
                setRunWidth(width);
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
            <button
              aria-pressed={follow}
              onClick={() => {
                if (fpv) setOnboard(false);
                else setFollow(!follow);
              }}
            >
              {follow || fpv ? "Full course" : "Follow car"}
            </button>
            {cameraCount > 0 && (
              <button
                aria-pressed={fpv}
                onClick={() => {
                  setCameraError(false);
                  setFollow(false);
                  setOnboard(!fpv);
                }}
              >
                Onboard camera
              </button>
            )}
            <button disabled={!record.current.length} onClick={save}>
              Telemetry CSV
            </button>
          </div>
          {cameraError && (
            <div role="alert" className="errorBox">
              Onboard view requires WebGL. The overhead map is still available.
            </div>
          )}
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
            {fpv
              ? "Simulated camera view. Adjust the angles in Test conditions. The mint arrow on the map shows car heading."
              : `${footprint(width)} · ${+course.scale.toFixed(3)} m grid. The white arrow shows heading. The mint line shows travel direction.`}{" "}
            {course.path &&
              "Follow the chevrons. Leaving the lane with the car’s centre invalidates the lap. Timing restarts at the line. "}
            Auto sizes the floor for the car and locks it until reset. Start the
            test, then hold WASD or arrow keys. Space brakes. Releasing a key
            returns to the slider setting. Cones are markers. The course uses a
            simplified rear-drive model with limited tyre grip.
          </p>
        </div>
        <FitChecks lab={lab} />
      </section>
    </main>
  );
}
