import { useRef, useState } from "react";
import type { LabProps } from "./vehicle";
import { type Point, fmt } from "./model";
import {
  contour,
  vertices,
  holes,
  edges,
  rect,
  margin,
  contains,
  overlaps,
} from "./outline";
import { equipment, wheelZones, steeringZones } from "./adaptive";
import { harness } from "./kiosk";

type Props = {
  lab: LabProps;
  active: number;
  select: (i: number) => void;
  move: (i: number, p: Point, first: boolean) => void;
  insert: (i: number) => void;
  grid: number;
  zones: boolean;
  dimensions: boolean;
  invalid: boolean;
};
const pairs = (p: Point[]) => p.map(([x, y]) => [-y, -x].join(",")).join(" ");
export function ChassisPlan({
  lab,
  active,
  select,
  move,
  insert,
  grid,
  zones,
  dimensions,
  invalid,
}: Props) {
  const { v, g } = lab,
    c = v.chassis,
    p = vertices(v),
    outline = contour(v);
  const { fronts, rear } = wheelZones(lab);
  const items = equipment(v, g);
  const [zoom, setZoom] = useState(1);
  const drag = useRef<{
    i: number;
    start: boolean;
    matrix: DOMMatrix;
    bounds: string;
  } | null>(null);
  const [, refresh] = useState(0);
  const svg = useRef<SVGSVGElement>(null);
  const [a, b] = [
    Math.min(...outline.map((q) => q[0])),
    Math.max(...outline.map((q) => q[0])),
  ];
  const [d, f] = [
    Math.min(...outline.map((q) => -q[1])),
    Math.max(...outline.map((q) => -q[1])),
  ];
  const length = v.wheelbase + v.tagGap;
  const track = Math.max(g.pivot + g.offset, v.track / 2) + g.width;
  const lo = Math.min(-g.diameter * 0.8, d),
    hi = Math.max(length + g.diameter * 0.8, f);
  const scale = Math.max((hi - lo) / 820, track / 260) / zoom;
  const span = Math.max(track, Math.abs(a), Math.abs(b));
  const centre = (hi + lo) / 2;
  const factor = Math.max(0, 1 - 1 / zoom);
  const X = centre + (-p[active][1] - centre) * factor,
    w = (hi - lo) / zoom + 126 * scale,
    h = (2 * span) / zoom + 120 * scale;
  const bounds =
    drag.current?.bounds ??
    [X - w / 2, -p[active][0] * factor - h / 2, w, h].join(" ");
  const pitch = grid
    ? Math.max(grid, scale * 5)
    : 10 ** Math.floor(Math.log10(length)) * 0.1;
  const guides = [0, -v.wheelbase, ...(v.tagGap ? [-length] : [])];
  const holesNow = holes(v);
  const z = c?.tyre ?? 0;
  const ink = invalid ? "#fa786e" : "#5bdfbf";
  const font = 13 * scale;
  return (
    <div className="deckCanvas">
      <div className="planZoom">
        <button
          aria-label="Zoom out"
          onClick={() => setZoom(Math.max(0.5, zoom / 1.2))}
        >
          −
        </button>
        <button onClick={() => setZoom(1)}>Fit</button>
        <button
          aria-label="Zoom in"
          onClick={() => setZoom(Math.min(3, zoom * 1.2))}
        >
          +
        </button>
      </div>
      <svg
        ref={svg}
        aria-label="Chassis plan"
        viewBox={bounds}
        onPointerMove={(e) => {
          const state = drag.current;
          if (!state) return;
          const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(
            state.matrix,
          );
          const snap = (n: number) =>
            +Math.max(
              -2000,
              Math.min(2000, grid ? Math.round(n / grid) * grid : n),
            ).toFixed(3);
          let x = snap(-point.y),
            y = snap(-point.x);
          if (grid) {
            const target = holesNow.find(
              ([u, t]) => Math.hypot(u - x, t - y) < grid * 0.7,
            );
            if (target) [x, y] = target;
            if (Math.abs(x) < grid * 0.6) x = 0;
          }
          move(state.i, [x, y], state.start);
          state.start = false;
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onPointerUp={() => {
          drag.current = null;
          refresh((n) => n + 1);
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        <defs>
          <pattern
            id="deck-grid"
            width={pitch}
            height={pitch}
            patternUnits="userSpaceOnUse"
          >
            <path
              d={`M 0 ${pitch} V 0 H ${pitch}`}
              fill="none"
              stroke="#35414e"
              strokeWidth={0.75 * scale}
            />
          </pattern>
        </defs>
        <rect
          x={X - w}
          y={-h}
          width={w * 2}
          height={2 * h}
          fill="url(#deck-grid)"
        />
        <g
          fontSize={font}
          textAnchor="middle"
          fontFamily="var(--mono)"
          fill="#b1c1d4"
        >
          {guides.map((y, i) => (
            <g key={i}>
              <line
                x1={-y}
                x2={-y}
                y1={-span - 18 * scale}
                y2={span + 16 * scale}
                stroke="#4d7183"
                strokeDasharray={5 * scale}
                strokeWidth={scale}
              />
              <text x={-y} y={-span - 25 * scale}>
                {["FRONT", "REAR", "TAG"][i]}
              </text>
            </g>
          ))}
          <line
            x1={lo}
            x2={hi}
            y1={0}
            y2={0}
            stroke="#68849c"
            strokeWidth={scale}
            strokeDasharray={6 * scale}
          />
          <polygon
            points={pairs(outline)}
            fill={ink}
            fillOpacity=".14"
            stroke={ink}
            strokeWidth={2.3 * scale}
          />
          {zones &&
            [...fronts, ...rear].map((poly, i) => {
              const hit = overlaps(outline, poly),
                near = overlaps(outline, poly, z);
              const color = hit ? "#fa766b" : near ? "#f5c46a" : "#ba91fb";
              return (
                <polygon
                  key={i}
                  points={pairs(poly)}
                  stroke={color}
                  strokeWidth={Math.max(z * 2, 1.3 * scale)}
                  strokeOpacity=".6"
                  fill={color}
                  fillOpacity=".18"
                >
                  <title>
                    {hit
                      ? "Wheel overlap"
                      : near
                        ? "Clearance band"
                        : "Wheel sweep"}
                  </title>
                </polygon>
              );
            })}
          {zones &&
            steeringZones(lab).map((shape, i) => (
              <polygon
                key={"arm" + i}
                points={pairs(shape)}
                fill="#b18af5"
                fillOpacity=".14"
                stroke="#b18af5"
                strokeWidth={scale}
                strokeDasharray={3 * scale}
              />
            ))}
          {zones &&
            items.map(({ label, mounted, box: [x, y, width, l] }, i) => {
              const q = rect(x, y, width, l),
                color =
                  mounted && !contains(outline, q)
                    ? "#ff8678"
                    : mounted
                      ? "#76baff"
                      : "#d6adff";
              return (
                <g key={i}>
                  <polygon
                    points={pairs(q)}
                    stroke={color}
                    strokeWidth={scale}
                    fill={color}
                    fillOpacity=".15"
                  />
                  <text
                    x={-y}
                    y={-x}
                    dy=".35em"
                    fill={color}
                    fontSize={Math.min(
                      font,
                      (l * 1.55) / label.length,
                      width * 0.7,
                    )}
                  >
                    {label}
                  </text>
                </g>
              );
            })}
          {zones &&
            v.kiosk &&
            harness(lab).map((wire, i) => (
              <polyline
                key={i}
                points={pairs(
                  wire.curve.getPoints(40).map((pt) => [pt.x, pt.y]),
                )}
                fill="none"
                stroke={wire.color}
                strokeOpacity=".6"
                strokeWidth={wire.radius * 2}
              />
            ))}
          {holesNow.map(([x, y, r], i) => (
            <circle
              key={i}
              cx={-y}
              cy={-x}
              r={r}
              fill="#0e141b"
              stroke={
                margin(outline, [x, y]) < r + (c?.edge ?? 0)
                  ? "#fa7469"
                  : "#85b8ff"
              }
              strokeWidth={1.6 * scale}
            />
          ))}
          {dimensions && (
            <g fill="#74ddca">
              <path
                d={`M${d} ${span + 12 * scale}v${12 * scale}m0 ${-6 * scale}H${f}m0 ${-6 * scale}v${12 * scale}`}
                stroke="#74ddca"
                strokeWidth={scale}
              />
              <text x={(d + f) / 2} y={span + 39 * scale}>
                L {fmt(f - d)} mm
              </text>
              <path
                d={`M${hi + 10 * scale} ${-b}h${12 * scale}m${-6 * scale} 0V${-a}m${-6 * scale} 0h${12 * scale}`}
                stroke="#ffae73"
                strokeWidth={scale}
              />
              <text
                fill="#ffae73"
                transform={`translate(${hi + 37 * scale},${-(a + b) / 2}) rotate(-90)`}
              >
                W {fmt(b - a)} mm
              </text>
            </g>
          )}
          {edges(p).map(([[x, y], [u, t]], i) => (
            <g key={i}>
              {dimensions && Math.hypot(u - x, t - y) > scale * 82 && (
                <text
                  fill={ink}
                  transform={`translate(${-(y + t) / 2},${-(x + u) / 2}) rotate(${(Math.atan2(x - u, y - t) * 180) / Math.PI + (y < t ? 180 : 0)})`}
                  y={-6 * scale}
                  className="edgeText"
                >
                  {fmt(Math.hypot(u - x, t - y))}
                </text>
              )}
              <line
                x1={-y}
                y1={-x}
                x2={-t}
                y2={-u}
                stroke="transparent"
                strokeWidth={14 * scale}
                className="insertEdge"
                aria-label={"Insert after vertex " + (i + 1)}
                onClick={() => insert(i)}
              >
                <title>Insert vertex</title>
              </line>
            </g>
          ))}
          {p.map(([x, y], i) => (
            <g
              key={i}
              className="deckVertex"
              role="button"
              tabIndex={0}
              aria-label={"Vertex " + (i + 1)}
              aria-pressed={i === active}
              onKeyDown={(e) => {
                if (e.key === "Enter") select(i);
              }}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                select(i);
                drag.current = {
                  i,
                  start: true,
                  matrix: svg.current!.getScreenCTM()!.inverse(),
                  bounds,
                };
                svg.current!.setPointerCapture(e.pointerId);
              }}
            >
              <circle
                cx={-y}
                cy={-x}
                r={(i === active ? 8 : 6) * scale}
                fill={i === active ? "#ff9a5b" : "#102029"}
                stroke={i === active ? "#ffbd89" : ink}
                strokeWidth={2 * scale}
              />
              <circle cx={-y} cy={-x} r={10 * scale} fill="transparent" />
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}
