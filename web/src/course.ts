import { bodyLength } from "./formula";
import { drive, rad, servo, type LabProps } from "./vehicle";

// Layouts use a 16 × 10 drawing. Multiply by course.scale to get metres.
// Each circuit begins on the lower straight, heading right.
type Point = [number, number];
type Bend = [number, number, number]; // vertex x, y and tangent radius
type Circuit = {
  hint: string;
  lane: number;
  pace: number; // fraction of full speed targeted in the tightest bend
  bends: Bend[];
};
const circuits: Record<string, Circuit> = {
  "Pocket sprint": {
    hint: "Short straights and a diagonal return for micro cars.",
    lane: 1.65,
    pace: 0.5,
    bends: [
      [-6.3, 3.1, 1.35],
      [6.3, 3.1, 1.7],
      [6.3, -3.1, 1.7],
      [1, -3.1, 2.4],
      [-6.3, 0.1, 1.35],
    ],
  },
  "Mall loop": {
    hint: "A wide start straight and a slow infield for kiosk racing.",
    lane: 2,
    pace: 0.75,
    bends: [
      [-6.1, 3.1, 1.9],
      [6.1, 3.1, 1.9],
      [6.1, -3.1, 1.65],
      [1.65, -3.1, 1.35],
      [1.65, -0.2, 1.35],
      [-1.65, -0.2, 1.35],
      [-1.65, -3.1, 1.35],
      [-6.1, -3.1, 1.65],
    ],
  },
  "Drift S": {
    hint: "Link alternating bends and practise drift transitions.",
    lane: 1.95,
    pace: 0.54,
    bends: [
      [-6.15, 3.15, 1.65],
      [6.15, 3.15, 1.65],
      [6.15, -3.15, 1.6],
      [2.1, -3.15, 1.65],
      [-1, 0.25, 1.5],
      [-3.6, -3.15, 1.45],
      [-6.15, -3.15, 1.3],
    ],
  },
  "Grand Prix": {
    hint: "Brake for the hairpin, then accelerate through the chicane.",
    lane: 1.55,
    pace: 0.47,
    bends: [
      [-4.5, 3.3, 1.3],
      [6.4, 3.3, 1.6],
      [6.4, 0.05, 1.6],
      [1.5, 0.05, 1.25],
      [1.5, -3.3, 1.25],
      [-6.4, -3.3, 1.35],
      [-6.4, -0.3, 1.2],
      [-4.5, 1.15, 1.15],
    ],
  },
  "Touring circuit": {
    hint: "Sweeping corners and extra lane width for long wheelbases.",
    lane: 2.5,
    pace: 0.75,
    bends: [
      [-5.9, 3, 2.55],
      [5.9, 3, 2.4],
      [5.9, -3, 2.4],
      [-1.5, -3, 3.1],
      [-5.9, -1.6, 2.45],
    ],
  },
  "Speed oval": {
    hint: "Long acceleration zones and constant-radius turns for fast cars.",
    lane: 2.25,
    pace: 0.95,
    bends: [
      [-6.1, 3, 3],
      [6.1, 3, 3],
      [6.1, -3, 3],
      [-6.1, -3, 3],
    ],
  },
};
export const racingCourses = Object.keys(circuits);
export const practiceCourses = ["Skidpad", "Slalom"];
export const trackWidths = [
  3.2, 4.8, 6.4, 8, 9.6, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96,
];
export const footprint = (width: number) =>
  `${width} × ${+((width * 10) / 16).toFixed(2)} m`;

export function recommendCourse(lab: LabProps) {
  const { v, g, workshop } = lab;
  if (v.kiosk) return "Mall loop";
  if (v.modelScale >= 32) return "Pocket sprint";
  if (v.bodyStyle === "KMB" || v.bodyStyle === "Defender")
    return "Touring circuit";
  if (drive(v, g, 100, workshop).speed > 8) return "Speed oval";
  if (v.bodyStyle === "Formula 1") return "Grand Prix";
  return v.bodyStyle === "Drift" ? "Drift S" : "Pocket sprint";
}

// Round each vertex with a circular arc tangent to its adjacent straights.
// The same sampled line drives painting, lap timing and off-track checks.
function route({ bends, lane }: Circuit) {
  const points: Point[] = [[-2, bends[0][1]]],
    cones: Point[] = [];
  for (let i = 1; i <= bends.length; i++) {
    const [ax, ay] = bends[i - 1];
    const [x, y, r] = bends[i % bends.length];
    const [bx, by] = bends[(i + 1) % bends.length];
    const a = Math.atan2(y - ay, x - ax);
    const delta = Math.atan2(by - y, bx - x) - a;
    const sweep = Math.atan2(Math.sin(delta), Math.cos(delta));
    const trim = r * Math.tan(Math.abs(sweep) / 2);
    const side = Math.sign(sweep);
    const cx = x - trim * Math.cos(a) - side * r * Math.sin(a);
    const cy = y - trim * Math.sin(a) + side * r * Math.cos(a);
    const point = (angle: number, radius: number): Point => [
      cx + side * radius * Math.sin(angle),
      cy - side * radius * Math.cos(angle),
    ];
    const count = Math.ceil(Math.abs(sweep) * 12);
    for (let j = 0; j <= count; j++)
      points.push(point(a + (sweep * j) / count, r));
    cones.push(point(a + sweep / 2, r - lane / 2 - 0.23));
  }
  points.push(points[0]);
  let length = 0;
  const segments = points.slice(1).flatMap(([x, y], i) => {
    const [sx, sy] = points[i],
      dx = x - sx,
      dy = y - sy,
      distance = Math.hypot(dx, dy);
    if (distance < 1e-6) return [];
    const offset = length;
    length += distance;
    return [{ sx, sy, dx, dy, distance, offset }];
  });
  return { points, cones, length, segments };
}
const routes = Object.fromEntries(
  racingCourses.map((name) => [name, route(circuits[name])]),
);

export function makeCourse(name: string, width: number) {
  const circuit = circuits[name];
  const path = routes[name];
  const cones: Point[] =
    path?.cones ??
    (name === "Skidpad"
      ? Array.from(
          { length: 18 },
          (_, i) =>
            [
              4.6 * Math.cos((i * Math.PI) / 9),
              1.6 * Math.sin((i * Math.PI) / 9),
            ] as Point,
        )
      : Array.from({ length: 6 }, (_, i) => [i * 1.7 - 2, 2.5] as Point));
  const scale = width / 16;
  const [x, y] = path?.points[0] ?? [-3.4, 2.5];
  return {
    name,
    scale,
    width,
    path,
    cones,
    circuit,
    start: { x: (x - 0.6) * scale, y: y * scale },
  };
}
export type Course = ReturnType<typeof makeCourse>;

export function courseFit(lab: LabProps, name: string) {
  const { v, g, workshop, rows } = lab;
  const circuit = circuits[name];
  const radius = circuit ? Math.min(...circuit.bends.map((b) => b[2])) : 1.5;
  const length = bodyLength(v) / 1000;
  const width =
    Math.max(v.bodyW, v.track + g.width, 2 * (g.pivot + g.offset) + g.width) /
    1000;
  const speed = Math.min(
    drive(v, g, 100, workshop).speed,
    v.kiosk ? v.speedLimit / 3.6 : Infinity,
  );
  // Use the weaker steering lock reachable continuously from neutral.
  const lock = Math.min(
    ...[-1, 1].map((side) => {
      let maximum = 0;
      for (let i = 0; i <= 100; i += 2) {
        const { error, pose } = servo(v, g, side * i, rows);
        if (error || !pose?.wheels || pose.status !== "Clear") break;
        maximum = Math.max(
          maximum,
          (side * (pose.wheels[0].angle + pose.wheels[1].angle) * rad) / 2,
        );
      }
      return maximum;
    }),
  );
  const minimumRadius =
    lock > 0 ? v.wheelbase / 1000 / Math.tan(Math.min(lock, 1.4)) : Infinity;
  const minWidth = Math.max(
    (16 * width) / (circuit?.lane ?? 1.8),
    (16 * minimumRadius) / radius,
  );
  const paceRadius = (speed * (circuit?.pace ?? 0.5)) ** 2 / (9.81 * v.grip);
  // Allow 19 car lengths across the room, four car widths across the lane,
  // 2.7 seconds of travel at full speed and a margin over steering lock.
  const target = Math.max(
    length * 19,
    (16 * width * 4) / (circuit?.lane ?? 1.8),
    speed * 2.7,
    (16 * paceRadius) / radius,
    Number.isFinite(minWidth) ? minWidth * 1.25 : 0,
  );
  const recommended =
    trackWidths.find((w) => w >= target) ?? trackWidths[trackWidths.length - 1];
  return { recommended, minWidth, radius, speed };
}

export function newLap() {
  return {
    progress: 0,
    started: 0,
    invalid: false,
    offTrack: false,
    laps: 0,
    last: 0,
    best: 0,
  };
}

export function updateLap(
  lap: ReturnType<typeof newLap>,
  course: Course,
  x: number,
  y: number,
  seconds: number,
) {
  const { path, circuit, scale } = course;
  if (!path) return;
  let nearest = Infinity,
    progress = 0;
  for (const { sx, sy, dx, dy, distance, offset } of path.segments) {
    const u = x / scale - sx,
      v = y / scale - sy;
    const t = Math.max(
      0,
      Math.min(1, (u * dx + v * dy) / (distance * distance)),
    );
    const d = (u - t * dx) ** 2 + (v - t * dy) ** 2;
    if (d < nearest) {
      nearest = d;
      progress = (offset + t * distance) / path.length;
    }
  }
  lap.offTrack = nearest > (circuit.lane / 2) ** 2;
  if (lap.offTrack) lap.invalid = true;
  // Only forward crossings count. Reversing back over the line cancels timing.
  if (lap.progress < 0.1 && progress > 0.9) lap.started = 0;
  if (lap.progress > 0.9 && progress < 0.1 && !lap.offTrack) {
    if (lap.started && !lap.invalid) {
      lap.laps++;
      lap.last = seconds - lap.started;
      lap.best = lap.best ? Math.min(lap.best, lap.last) : lap.last;
    }
    lap.started = seconds;
    lap.invalid = false;
  }
  lap.progress = progress;
}

export function paintCourse(
  ctx: CanvasRenderingContext2D,
  course: Course,
  perspective = false,
) {
  ctx.fillStyle = perspective ? "#49525c" : "#1b222a";
  ctx.fillRect(-9, -6, 18, 12);
  ctx.strokeStyle = perspective ? "#65707b" : "#29333e";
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
  ctx.strokeStyle = perspective ? "#d8e2e8" : "#54616f";
  ctx.lineWidth = 0.035;
  if (course.path) {
    const {
      path,
      circuit: { lane },
    } = course;
    ctx.save();
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (const [x, y] of path.points) ctx.lineTo(x, y);
    ctx.closePath();
    const stripe = (color: string, width: number, dash: number[] = []) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.stroke();
    };
    stripe("#e7eef0", lane + 0.23);
    stripe("#eb634a", lane + 0.23, [0.25, 0.25]);
    stripe("#f1f5f4", lane + 0.065);
    stripe(perspective ? "#363f49" : "#34404d", lane);
    stripe(perspective ? "#adb8c3" : "#718495", 0.026, [0.18, 0.24]);
    ctx.setLineDash([]);
    // Mark the driving direction at regular intervals along the centreline.
    for (let i = 0; i < 9; i++) {
      const at = ((i + 0.4) * path.length) / 9;
      const seg = path.segments.find((s) => s.offset + s.distance >= at)!;
      const t = (at - seg.offset) / seg.distance;
      ctx.save();
      ctx.translate(seg.sx + t * seg.dx, seg.sy + t * seg.dy);
      ctx.rotate(Math.atan2(seg.dy, seg.dx));
      ctx.strokeStyle = "#9cdbd6";
      ctx.lineWidth = 0.065;
      ctx.beginPath();
      ctx.moveTo(-0.11, -0.17);
      ctx.lineTo(0.1, 0);
      ctx.lineTo(-0.11, 0.17);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  } else if (course.name === "Skidpad") {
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
  const [lineX, lineY] = course.path?.points[0] ?? [-4.46, 2.5];
  const tile = (course.circuit?.lane ?? 1.68) / 12;
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = (i + j) % 2 ? "#e9eceb" : "#303841";
      ctx.fillRect(lineX + (j - 1) * tile, lineY + (i - 6) * tile, tile, tile);
    }
}
