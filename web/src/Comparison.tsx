import { ChartSpline, GitCompareArrows } from "lucide-react";
import {
  ids,
  colour,
  nearest,
  signed,
  fmt,
  worst,
  keys,
  fields,
  type Profile,
  type Pose,
  type Id,
} from "./model";

type Props = {
  p: Profile;
  rows: Record<Id, Pose[]>;
  d: number;
  jump: (id: Id, d: number) => void;
  id: Id;
};
export function Comparison({ p, rows, d, jump, id }: Props) {
  const limits = ids.flatMap((i) =>
    rows[i].length ? [rows[i][0].d, rows[i].at(-1)!.d] : [],
  );
  const low = limits.length ? Math.min(...limits) : -6,
    high = limits.length ? Math.max(...limits) : 6;
  const bound = Math.max(
    5,
    5 *
      Math.ceil(
        Math.max(
          0,
          ...ids.flatMap((i) =>
            rows[i].flatMap(
              (r) => r.wheels?.map((w) => Math.abs(w.angle)) || [],
            ),
          ),
        ) / 5,
      ),
  );
  const x = (v: number) => 40 + (485 * (v - low)) / (high - low);
  const y = (a: number) => 78 - (a / bound) * 66;
  const changed = keys.filter((k) => p.A[k] !== p.B[k]);
  function path(i: Id, side: number) {
    let s = "",
      start = true;
    for (const r of rows[i]) {
      if (r.error) {
        start = true;
        continue;
      }
      s += (start ? "M" : "L") + x(r.d) + " " + y(r.wheels[side].angle);
      start = false;
    }
    return s;
  }
  return (
    <section className="results">
      <div className="card graph">
        <h2>
          <ChartSpline />
          Wheel angles <span className="spacer" />
          <span className="legend">
            Left <i />
            Right <i />
          </span>
        </h2>
        <svg
          className="chart"
          viewBox="-22 0 580 186"
          role="img"
          aria-label="Left and right headings by rack travel for both setups"
          onClick={(e) => {
            const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(
              e.currentTarget.getScreenCTM()!.inverse(),
            );
            const pos = Math.max(
              low,
              Math.min(high, low + ((point.x - 40) / 485) * (high - low)),
            );
            const choices = ids
              .flatMap((i) => {
                const r = nearest(rows[i], pos);
                return (
                  r?.wheels?.map((w) => ({
                    i,
                    r,
                    distance: Math.abs(y(w.angle) - point.y),
                  })) || []
                );
              })
              .sort((a, b) => a.distance - b.distance);
            const first = choices[0];
            if (first) jump(first.i, first.r.d);
          }}
        >
          {[-1, -0.5, 0, 0.5, 1].map((v) => (
            <g key={v}>
              <path
                d={`M40 ${y(bound * v)}H525`}
                stroke={v ? "#293039" : "#495364"}
              />
              <text x="32" y={y(bound * v) + 4} textAnchor="end">
                {bound * v}°
              </text>
            </g>
          ))}
          {[low, low / 2, 0, high / 2, high].map((v) => (
            <g key={v}>
              <path d={`M${x(v)} 12V144`} stroke="#293039" />
              <text x={x(v)} y="160" textAnchor="middle">
                {+v.toFixed(3)}
              </text>
            </g>
          ))}
          <text x="283" y="180" textAnchor="middle">
            Rack travel (mm)
          </text>
          <path d={`M${x(d)} 7V144`} stroke="#aeb9c7" strokeDasharray="3 3" />
          {ids.map((i) => (
            <g key={i} stroke={colour[i]} strokeWidth="2.2" fill="none">
              {[0, 1].map((s) => (
                <path
                  key={s}
                  d={path(i, s)}
                  strokeDasharray={s ? "5 4" : undefined}
                />
              ))}
              {nearest(rows[i], d)?.wheels?.map((w, s) => (
                <circle
                  key={s}
                  cx={x(d)}
                  cy={y(w.angle)}
                  r={i === id ? 4 : 2.6}
                  fill="#161c23"
                />
              ))}
            </g>
          ))}
        </svg>
      </div>
      <div className="card compare">
        <h2>
          <GitCompareArrows />
          Setup comparison
        </h2>
        <table>
          <thead>
            <tr>
              <th>Full sweep</th>
              {ids.map((i) => (
                <th key={i} style={{ color: colour[i] }}>
                  Setup {i}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Peak |angle|</td>
              {ids.map((i) => (
                <td key={i}>
                  {worst(rows[i])
                    ? fmt(
                        Math.max(
                          ...rows[i].flatMap(
                            (r) =>
                              r.wheels?.map((w) => Math.abs(w.angle)) || [],
                          ),
                        ),
                      ) + "°"
                    : "—"}
                </td>
              ))}
            </tr>
            <tr>
              <td>Smallest gap</td>
              {ids.map((i) => {
                const w = worst(rows[i]);
                return (
                  <td key={i}>
                    {w ? (
                      <button
                        className={w.status === "Clear" ? "link" : "warning"}
                        title="Inspect closest pose"
                        onClick={() => jump(i, w.d)}
                      >
                        {w.status === "Clear" ? fmt(w.gap) + " mm" : w.status}
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                );
              })}
            </tr>
            {changed.map((k) => (
              <tr key={k}>
                <td>{fields[k]}</td>
                {ids.map((i) => (
                  <td key={i}>{Number.isFinite(p[i][k]) ? p[i][k] : "—"} mm</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!changed.length && <small>Identical layouts</small>}
        {(p.A.low !== p.B.low || p.A.high !== p.B.high) && (
          <p className="warning">
            Different rack limits. Peaks cover different ranges.
          </p>
        )}
        {ids.map((i) => {
          const bad = rows[i].filter((r) => r.error);
          const spans: string[] = [];
          for (let j = 0; j < rows[i].length; j++) {
            if (!rows[i][j].error) continue;
            const start = rows[i][j].d;
            while (rows[i][j + 1]?.error) j++;
            const end = rows[i][j].d;
            spans.push(
              start === end
                ? signed(start)
                : signed(start) + " to " + signed(end),
            );
          }
          return bad.length ? (
            <button
              key={i}
              className="warning"
              onClick={() => jump(i, bad[0].d)}
            >
              {i} · {bad.length} invalid samples ({spans.join(", ")} mm)
            </button>
          ) : null;
        })}
        <small>
          Sampled every 0.1 mm at fixed ride height. Select a minimum gap to
          inspect it.
        </small>
      </div>
    </section>
  );
}
