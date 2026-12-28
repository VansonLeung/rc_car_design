import { referenceLayout, referencePose } from "./scaling";
import { useState } from "react";
import {
  Minus,
  Plus,
  Scan,
  Layers,
  MoveUp,
  TriangleAlert,
  Move,
} from "lucide-react";
import { LinkageHandles, type LinkageEditor } from "./LinkageHandles";
import {
  colour,
  fmt,
  axes,
  fields,
  type Pose,
  type Layout,
  type Point,
  type Id,
  type Wheel,
} from "./model";

function Bolt({ x, y, r = 1.75 }: { x: number; y: number; r?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r})`}>
      <circle r="1" fill="#10151b" stroke="#080a0e" strokeWidth=".18" />
      <circle r=".84" fill="url(#ring)" />
      <path d="M-.44 0L-.22 -.38H.22L.44 0L.22 .38H-.22Z" fill="#151a20" />
    </g>
  );
}
function Tread({ g, w, hot }: { g: Layout; w: Wheel; hot: boolean }) {
  const [x, y] = w.centre;
  return (
    <g transform={`translate(${x} ${y}) rotate(${w.angle})`}>
      <g transform={`scale(${g.width / 20} ${g.diameter / 60})`}>
        <rect
          x="-10"
          y="-30"
          width="20"
          height="60"
          rx="3.6"
          fill="url(#rubber)"
          stroke={hot ? "#ff6262" : "#677481"}
          strokeWidth=".35"
        />
        <rect
          x="-9.6"
          y="-29.5"
          width="19.2"
          height="59"
          rx="3.3"
          fill="url(#pattern)"
        />
        {[-5, 0, 5].map((x) => (
          <path
            key={x}
            d={`M${x} -29.6v59.2`}
            stroke="#090c10"
            strokeWidth=".85"
          />
        ))}
        <rect
          x="-9"
          y="-29"
          width="18"
          height="58"
          rx="3"
          fill="none"
          stroke="#8b9aaa"
          strokeOpacity=".26"
          strokeWidth=".26"
        />
      </g>
      <path
        d={`M0 ${-g.diameter / 2 - 4}V${g.diameter / 2 + 4}`}
        stroke="#b6c6d4"
        strokeOpacity=".55"
        strokeDasharray="2 1"
        strokeWidth=".23"
      />
    </g>
  );
}

function Link({ from, to }: { from: Point; to: Point }) {
  const dx = to[0] - from[0],
    dy = to[1] - from[1],
    length = Math.hypot(dx, dy);
  return (
    <g
      transform={`translate(${from.join(" ")}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`}
    >
      <rect
        x="0"
        y="-1.05"
        width={length}
        height="2.1"
        fill="url(#steel)"
        stroke="#0e1116"
        strokeWidth=".24"
      />
      <rect
        x={length * 0.25}
        y="-1.6"
        width={length * 0.5}
        height="3.2"
        rx=".7"
        fill="url(#steel)"
        stroke="#141920"
        strokeWidth=".3"
      />
      {[0, length].map((v, i) => (
        <g key={i} transform={`translate(${v} 0) scale(${i ? -1 : 1} 1)`}>
          <rect
            width={length * 0.18}
            height="4"
            y="-2"
            rx=".6"
            fill="#414d5c"
            stroke="#7f8993"
            strokeWidth=".28"
          />
          <circle r="3.05" fill="#252e39" stroke="#83909c" strokeWidth=".32" />
          <Bolt x={0} y={0} r={1.9} />
        </g>
      ))}
    </g>
  );
}
function Rail({ g, x, hot }: { g: Layout; x: number; hot: boolean }) {
  const height = g.railMax - g.railMin;
  return (
    <g transform={`translate(${x} ${g.railMin})`}>
      <rect
        width={g.railWidth}
        height={height}
        rx=".5"
        fill="url(#rail)"
        stroke={hot ? "#ff625f" : "#697583"}
        strokeWidth=".32"
      />
      <rect
        x={g.railWidth * 0.23}
        y={height * 0.09}
        width={g.railWidth * 0.54}
        height={height * 0.82}
        rx=".45"
        fill="#1c232c"
        stroke="#697483"
        strokeWidth=".2"
      />
      {[0.04, 0.34, 0.66, 0.96].map((k) => (
        <Bolt
          key={k}
          x={g.railWidth / 2}
          y={height * k}
          r={Math.min(1.48, g.railWidth * 0.35)}
        />
      ))}
    </g>
  );
}
function Defs() {
  return (
    <defs>
      {[
        ["rubber", "#080b10", "#323a43", "#202630", "#373f49", "#090c11"],
        ["rail", "#2a333e", "#455160", "#384452", "#4c5765", "#262f3b"],
        ["steel", "#404b57", "#a3adba", "#dce4ec", "#85909e", "#3b444e"],
        ["ring", "#788496", "#e6edf4", "#afbac6", "#748697", "#313d4c"],
      ].map(([id, ...colors]) => (
        <linearGradient
          key={id}
          id={id}
          x2={id === "steel" ? 0 : 1}
          y2={id === "steel" ? 1 : 0}
        >
          {colors.map((c, i) => (
            <stop key={i} offset={i / 4} stopColor={c} />
          ))}
        </linearGradient>
      ))}
      <pattern
        id="pattern"
        width="20"
        height="4.25"
        x="-10"
        patternUnits="userSpaceOnUse"
      >
        <path
          d="M0 1l5 1.5M5 1l5 2 5-2M15 2.5L20 1"
          fill="none"
          stroke="#06090e"
          strokeWidth=".85"
        />
        <path
          d="M0 .42l5 1.5M5 .42l5 2 5-2M15 1.92L20 .42"
          fill="none"
          stroke="#5b6775"
          strokeWidth=".25"
        />
      </pattern>
      <pattern id="minor" width="5" height="5" patternUnits="userSpaceOnUse">
        <path d="M0 5V0H5" stroke="#20282f" strokeWidth=".17" fill="none" />
      </pattern>
      <pattern id="major" width="25" height="25" patternUnits="userSpaceOnUse">
        <rect width="25" height="25" fill="url(#minor)" />
        <path d="M0 25V0H25" stroke="#303a44" strokeWidth=".25" fill="none" />
      </pattern>
    </defs>
  );
}

export function Assembly({
  unit = 1,
  id,
  g,
  r,
  other,
  overlay,
  toggle,
  onTravel,
  editor,
}: {
  unit?: number;
  id: Id;
  g: Layout;
  r?: Pose;
  other?: Pose;
  overlay: boolean;
  toggle: () => void;
  onTravel: (d: number) => void;
  editor: LinkageEditor;
}) {
  if (unit !== 1) {
    g = referenceLayout(g, unit);
    if (r) r = referencePose(r, unit);
    if (other) other = referencePose(other, unit);
  }
  const [handles, showHandles] = useState(true);
  const [fixedView, setFixedView] = useState<Point>();
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState([0, 0]);
  const [drag, start] = useState<number[]>();
  const tint = colour[id],
    alt = colour[id === "A" ? "B" : "A"];
  const wheels = r?.preview ?? r?.wheels;
  const looseEnds =
    r?.preview?.flatMap((w) => (w.rodEnd ? [w.rodEnd] : [])) ?? [];
  const tyreRadius = Math.hypot(g.width, g.diameter) / 2 + Math.abs(g.offset);
  const width =
    fixedView?.[0] ??
    Math.max(
      100,
      g.pivot + Math.max(tyreRadius, g.arm) + 10,
      Math.abs(g.leftX) + g.railWidth,
      Math.abs(g.rightX) + g.railWidth,
      g.rack + Math.max(g.high, -g.low) + 6,
      ...looseEnds.map(([x]) => Math.abs(x) + 6),
    );
  const height =
    fixedView?.[1] ??
    Math.max(
      58,
      -g.railMin + 6,
      g.railMax + 6,
      g.arm + 6,
      Math.abs(g.rackY) + 15,
      tyreRadius + 6,
      ...looseEnds.map(([, y]) => Math.abs(y) + 6),
    );
  const bad = r && !r.error && r.status !== "Clear";
  const reset = () => {
    setZoom(1);
    setPan([0, 0]);
  };
  const zoomTo = (n: number) => setZoom(Math.max(0.5, Math.min(4, n)));
  return (
    <>
      <div className="assembly">
        <div className="canvasTools">
          <div className="viewName">
            <span className="dot" style={{ background: tint }} />
            Setup {id} <span className="sep" />
            Top view
          </div>
          <div className="tools">
            <button
              className="showHandles"
              aria-label="Handles"
              aria-pressed={handles}
              title="Show or hide linkage handles"
              onClick={() => {
                showHandles(!handles);
                editor.highlight(undefined);
              }}
            >
              <Move size={15} />
              <span>Handles</span>
            </button>
            <button className="overlay" aria-pressed={overlay} onClick={toggle}>
              <Layers size={15} />
              Overlay {id === "A" ? "B" : "A"}
            </button>
            <div className="group">
              <button aria-label="Zoom out" onClick={() => zoomTo(zoom - 0.25)}>
                <Minus />
              </button>
              <button title="Reset view" onClick={reset}>
                {Math.round(zoom * 100)}%
              </button>
              <button aria-label="Zoom in" onClick={() => zoomTo(zoom + 0.25)}>
                <Plus />
              </button>
            </div>
            <button aria-label="Fit view" onClick={reset}>
              <Scan />
            </button>
          </div>
        </div>
        <svg
          className="mechanism"
          role="group"
          aria-label="Steering linkage viewed from above"
          viewBox={`${-width / zoom + pan[0]} ${-height / zoom + pan[1]} ${(2 * width) / zoom} ${(2 * height) / zoom}`}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            start([
              e.clientX,
              e.clientY,
              ...pan,
              (e.target as Element).closest(".rackHandle")
                ? (r?.d ?? NaN)
                : NaN,
            ]);
          }}
          onPointerMove={(e) => {
            if (drag) {
              const scale = e.currentTarget.getScreenCTM()!.a;
              if (Number.isFinite(drag[4]))
                onTravel(unit * (drag[4] + (e.clientX - drag[0]) / scale));
              else
                setPan([
                  drag[2] - (e.clientX - drag[0]) / scale,
                  drag[3] - (e.clientY - drag[1]) / scale,
                ]);
            }
          }}
          onPointerUp={() => start(undefined)}
          onPointerCancel={() => start(undefined)}
          onDoubleClick={reset}
        >
          <Defs />
          <rect
            x={pan[0] - (width / zoom) * 5}
            y={pan[1] - (height / zoom) * 5}
            width={(width / zoom) * 10}
            height={(height / zoom) * 10}
            fill="url(#major)"
          />
          <g transform="scale(1 -1)">
            <path
              d="M-10000 0H10000M0 -10000V10000"
              stroke="#516171"
              strokeWidth=".22"
              strokeDasharray="3 2"
            />
            {r && wheels && (
              <>
                {[g.leftX, g.rightX].map((x, i) => (
                  <Rail key={i} x={x} g={g} hot={!!bad && r.rail === i} />
                ))}
                {wheels.map((w, i) => (
                  <g key={i}>
                    <Tread w={w} g={g} hot={!!bad && r.tyre === i} />
                    {overlay && other?.wheels && (
                      <polygon
                        points={other.wheels[i].outline
                          .map((p) => p.join(","))
                          .join(" ")}
                        stroke={alt}
                        strokeWidth=".42"
                        strokeDasharray="2 1.2"
                        fill={alt}
                        fillOpacity=".07"
                      />
                    )}
                  </g>
                ))}
                <g
                  className="rackHandle"
                  style={{ cursor: "ew-resize" }}
                  transform={`translate(${r.d} ${g.rackY})`}
                >
                  <title>Drag rack left or right</title>
                  <rect
                    x={-g.rack}
                    y="-3.4"
                    width={2 * g.rack}
                    height="6.8"
                    fill="#171c22"
                    stroke={tint}
                    strokeWidth=".45"
                    rx="2"
                  />
                  <rect
                    x={-g.rack * 0.82}
                    y="-2.6"
                    width={g.rack * 1.64}
                    height="5.2"
                    fill={tint}
                    rx=".65"
                  />
                  <path
                    d={`M${-g.rack * 0.6} 0H${g.rack * 0.6}`}
                    stroke="#11161c"
                    strokeWidth="2.4"
                    strokeDasharray="1 1.15"
                    opacity=".5"
                  />
                </g>
                {wheels.map((w, i) => {
                  const s = i ? 1 : -1,
                    x = s * g.pivot;
                  return (
                    <g key={i}>
                      <g transform={`translate(${x} 0) rotate(${w.angle})`}>
                        <path
                          d={`M0 0H${g.offset * s}`}
                          stroke="#202933"
                          strokeWidth="7"
                        />
                        <path
                          d={`M0 0H${g.offset * s}`}
                          stroke="#778390"
                          strokeWidth="4"
                        />
                        <path
                          d={`M0 0V${-g.arm}`}
                          stroke="#10161c"
                          strokeWidth="6.7"
                          strokeLinecap="round"
                        />
                        <path
                          d={`M0 0V${-g.arm}`}
                          stroke={tint}
                          strokeWidth="5.6"
                          strokeLinecap="round"
                        />
                        <path
                          d={`M0 0V${-g.arm}`}
                          stroke="#151d26"
                          strokeOpacity=".45"
                          strokeWidth="2.5"
                        />
                        <circle
                          r="4.5"
                          fill={tint}
                          stroke="#141921"
                          strokeWidth=".5"
                        />
                        <Bolt x={0} y={0} r={2.95} />
                      </g>
                      <Link
                        from={w.rodEnd ?? w.hole}
                        to={[s * g.rack + r.d, g.rackY]}
                      />
                      {w.rodEnd && (
                        <g
                          className="jointMismatch"
                          stroke="#ff7669"
                          fill="none"
                          pointerEvents="none"
                        >
                          <path
                            d={`M${w.rodEnd}L${w.hole}`}
                            strokeWidth=".8"
                            strokeDasharray="1.4 .8"
                          />
                          <circle
                            cx={w.hole[0]}
                            cy={w.hole[1]}
                            r="1.65"
                            fill="#181820"
                            strokeWidth=".55"
                          />
                          <circle
                            cx={w.rodEnd[0]}
                            cy={w.rodEnd[1]}
                            r="3.1"
                            strokeWidth=".55"
                          />
                        </g>
                      )}
                    </g>
                  );
                })}
                {r.line && (
                  <g stroke="#68e4ba" strokeWidth=".48">
                    <path
                      d={`M${r.line[0]}L${r.line[1]}`}
                      strokeDasharray="1.2 .65"
                    />
                    {r.line.map((p, i) => (
                      <circle
                        key={i}
                        cx={p[0]}
                        cy={p[1]}
                        r=".72"
                        fill="#68e4ba"
                      />
                    ))}
                  </g>
                )}
                {handles && (
                  <LinkageHandles
                    g={g}
                    travel={r.d}
                    wheels={wheels}
                    unit={unit}
                    editor={editor}
                    viewWidth={(2 * width) / zoom}
                    viewHeight={(2 * height) / zoom}
                    freeze={(held) =>
                      setFixedView(held ? [width, height] : undefined)
                    }
                  />
                )}
              </>
            )}
          </g>
          {r && wheels && (
            <g
              pointerEvents="none"
              fontSize="3.2"
              fontFamily="IBM Plex Mono"
              textAnchor="middle"
            >
              {g.pivot > 28 && g.diameter < 85 && (
                <g>
                  <path
                    d={`M${-g.pivot} -36V-44M${g.pivot} -36V-44M${-g.pivot} -41H${g.pivot}`}
                    stroke="#8292a3"
                    fill="none"
                    strokeWidth=".23"
                  />
                  {[-1, 1].map((s) => (
                    <path
                      key={s}
                      d={`M${s * g.pivot} -41l${-s * 2.8} 1v-2Z`}
                      fill="#a0aebb"
                    />
                  ))}
                  <rect
                    x="-16"
                    y="-44"
                    width="32"
                    height="6"
                    rx="1"
                    fill="#151c22"
                  />
                  <text y="-39.85" fill="#d5dee8">
                    {Number((2 * g.pivot * unit).toFixed(3))} mm
                  </text>
                </g>
              )}
              <g transform={`translate(${r.d} ${-g.rackY + 10})`}>
                <path
                  d="M-15 0H-10M10 0H15M-13 -1.6L-15 0L-13 1.6M13 -1.6L15 0L13 1.6"
                  stroke={tint}
                  strokeWidth=".35"
                  fill="none"
                />
                <text y="1.15" fill={tint}>
                  {fmt(r.d * unit, Number.isInteger(r.d * unit * 10) ? 1 : 3)}{" "}
                  mm
                </text>
              </g>
            </g>
          )}
        </svg>
        <div className="orient">
          <MoveUp size={17} />
          FRONT
        </div>
        <small className="gridnote">
          {Number((5 * unit).toFixed(3))} mm grid
        </small>
        {handles && editor.active && (
          <div className="handleInfo">
            {fields[editor.active]}{" "}
            <strong>{editor.values[editor.active]} mm</strong>
          </div>
        )}

        {overlay && (!other || other.error) && (
          <div className="overlayNote">Overlay unavailable at this travel</div>
        )}
        {r?.wheels && (
          <small className={"closest " + (bad ? "warning" : "")}>
            <span className="dot" />
            {axes[r.tyre]} tyre · {axes[r.rail].toLowerCase()} rail
          </small>
        )}
      </div>
      {r?.error && (
        <div className="errorBox" role="status">
          <TriangleAlert size={16} />
          <span>
            <strong>Preview only</strong> · {r.error}
          </span>
          {r.preview?.map(
            (w, i) =>
              w.rodEnd && (
                <span key={i}>
                  {axes[i]} joint offset{" "}
                  {fmt(
                    unit *
                      Math.hypot(
                        w.rodEnd[0] - w.hole[0],
                        w.rodEnd[1] - w.hole[1],
                      ),
                  )}{" "}
                  mm
                </span>
              ),
          )}
        </div>
      )}
    </>
  );
}
