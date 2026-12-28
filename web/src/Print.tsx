import { ids, fmt, nearest, type Profile, type Pose, type Id } from "./model";
export function Print({
  name,
  p,
  rows,
}: {
  name: string;
  p: Profile;
  rows: Record<Id, Pose[]>;
}) {
  return (
    <section className="print">
      <h1>RC Workbench / {name}</h1>
      <p>
        Steering comparison · Rack and gaps in mm · Headings in degrees ·
        Positive turns left
      </p>
      <p>
        Steering arms · A {p.A.arm} mm · B {p.B.arm} mm · Grid at actual size
      </p>
      <table>
        <thead>
          <tr>
            {[
              "Setup",
              "Rack",
              "Left",
              "Right",
              "Gap",
              "Actual rack",
              "Left",
              "Right",
              "Gap",
              "Notes",
            ].map((label, i) => (
              <th key={i}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ids.flatMap((i) =>
            [p[i].low, p[i].low / 2, 0, p[i].high / 2, p[i].high].map((v) => {
              const r = nearest(rows[i], v);
              return (
                <tr key={i + v}>
                  <td>{i}</td>
                  <td>{v}</td>
                  {r?.wheels ? (
                    <>
                      <td>{fmt(r.wheels[0].angle)}</td>
                      <td>{fmt(r.wheels[1].angle)}</td>
                      <td>{r.status === "Clear" ? fmt(r.gap) : r.status}</td>
                    </>
                  ) : (
                    <td colSpan={3}>Invalid</td>
                  )}
                  <td />
                  <td />
                  <td />
                  <td />
                  <td />
                </tr>
              );
            }),
          )}
        </tbody>
      </table>
      <p>
        Print at 100% on A4. Verify the 100 mm line with a ruler. Each square is
        5 mm.
      </p>
      <svg width="180mm" height="133mm" viewBox="0 0 180 133">
        <defs>
          <pattern
            id="paper"
            patternUnits="userSpaceOnUse"
            width="5"
            height="5"
          >
            <path d="M0 5V0H5" fill="none" stroke="#888" strokeWidth=".22" />
          </pattern>
        </defs>
        <rect
          x="0"
          y="0"
          width="180"
          height="120"
          fill="url(#paper)"
          stroke="#666"
          strokeWidth=".25"
        />
        <path d="M90 0V120M0 60H180" stroke="#444" strokeWidth=".22" />
        <path
          d="M40 123V127M40 125H140M140 123V127"
          stroke="black"
          strokeWidth=".34"
        />
        <text x="90" y="132" fontSize="3.5" textAnchor="middle">
          100 mm
        </text>
      </svg>
    </section>
  );
}
