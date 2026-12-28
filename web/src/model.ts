export const fields = {
  arm: "Steering arm",
  rod: "Tie rod",
  pivot: "Pivot half-spacing",
  rack: "Rack half-spacing",
  rackY: "Rack Y",
  low: "Left limit",
  high: "Right limit",
  diameter: "Tyre diameter",
  width: "Tyre width",
  offset: "Hub offset",
  leftX: "Left rail X",
  rightX: "Right rail X",
  railWidth: "Rail width",
  railMin: "Rail start Y",
  railMax: "Rail end Y",
};
export type Key = keyof typeof fields;
export type Layout = Record<Key, number>;
export type Id = "A" | "B";
export const ids: Id[] = ["A", "B"];
export const colour = { A: "#ff8749", B: "#55baff" };
export type Profile = {
  workshop?: import("./parts").Workshop;
  vehicle?: import("./vehicle").Vehicle;
  version: 1;
  units: "mm";
  angles: "deg";
  A: Layout;
  B: Layout;
};
export type Point = [number, number];
export type Wheel = {
  angle: number;
  centre: Point;
  hole: Point;
  rodEnd?: Point;
  outline: Point[];
};
export type Pose = {
  d: number;
  preview?: Wheel[];
  wheels: Wheel[];
  gap: number;
  tyre: number;
  rail: number;
  status: "Clear" | "Touching" | "Overlap";
  line?: Point[];
  error?: string;
};
export const axes = ["Left", "Right"];
export const fmt = (n: number, digits = 2) =>
  Math.abs(n) < 0.5 * 10 ** -digits ? (0).toFixed(digits) : n.toFixed(digits);
export const signed = (n: number, digits = 2) =>
  (n > 0 && Number(fmt(n, digits)) > 0 ? "+" : "") + fmt(n, digits);
export const keys = Object.keys(fields) as Key[];
export function nearest(rows: Pose[], d: number) {
  if (!rows.length || d < rows[0].d || d > rows[rows.length - 1].d) return;
  // Sweeps are sorted, with extra samples at the limits and midpoints.
  let left = 0,
    right = rows.length - 1;
  while (right - left > 1) {
    const mid = (left + right) >> 1;
    if (rows[mid].d < d) left = mid;
    else right = mid;
  }
  return Math.abs(rows[right].d - d) < Math.abs(rows[left].d - d)
    ? rows[right]
    : rows[left];
}
export function worst(rows: Pose[]) {
  return rows
    .filter((r) => !r.error)
    .sort(
      (a, b) =>
        a.gap - b.gap ||
        Number(b.status === "Overlap") - Number(a.status === "Overlap"),
    )[0];
}
export const pagesBuild = import.meta.env.MODE === "pages";
export async function api(
  path: string,
  body?: unknown,
  method = "POST",
  signal?: AbortSignal,
) {
  if (pagesBuild) {
    const { pagesApi } = await import("./pages");
    signal?.throwIfAborted();
    return pagesApi(path, body);
  }
  const response = await fetch("/api/" + path, {
    method: body ? method : "GET",
    body: JSON.stringify(body),
    signal,
    headers: { "Content-Type": "application/json" },
  });
  if (!response.ok) {
    const err = await response.json().catch(() => null);
    throw new Error(err?.detail || "Could not complete request");
  }
  return response.json();
}
export function exportRows(name: string, p: Profile, rows: Record<Id, Pose[]>) {
  const output = [
    [
      "profile",
      "setup",
      "arm_mm",
      "rack_mm",
      "left_deg",
      "right_deg",
      "min_gap_mm",
      "measured_rack_mm",
      "measured_left_deg",
      "measured_right_deg",
      "measured_gap_mm",
      "approach",
      "notes",
      "status",
    ],
  ];
  ids.forEach((id) => {
    const { low, high, arm } = p[id];
    for (const d of [low, low / 2, 0, high / 2, high]) {
      const r = nearest(rows[id], d)!;
      output.push([
        name,
        id,
        String(arm),
        String(d),
        ...(r.error
          ? ["", "", ""]
          : [
              fmt(r.wheels[0].angle, 4),
              fmt(r.wheels[1].angle, 4),
              fmt(r.gap, 4),
            ]),
        "",
        "",
        "",
        "",
        "",
        "",
        r.error || r.status,
      ]);
    }
  });
  const a = document.createElement("a");
  a.download = name + "-steering.csv";
  a.href = URL.createObjectURL(
    new Blob([output.map((r) => r.join(",")).join("\r\n")], {
      type: "text/csv",
    }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
