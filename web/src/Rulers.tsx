import * as T from "three";
import { useImperativeHandle, useRef, useState, type Ref } from "react";

export type Measure = "Shell" | "Selection" | "Part";

// Measure installed vertices, not the corners of a rotated local bounding
// box. Reuse the result while orbiting or animating unrelated components.
export function measure(root: T.Object3D, target: Measure) {
  const items: { mesh: T.Mesh; transform: T.Matrix4; box: T.Box3 }[] = [];
  root.traverseVisible((mesh) => {
    if (!(mesh instanceof T.Mesh) || mesh.userData.invalid) return;
    if (target === "Shell" && !mesh.userData.printableSkin) return;
    if (target === "Selection" && !mesh.userData.highlighted) return;
    items.push({ mesh, transform: new T.Matrix4(), box: new T.Box3() });
  });
  const point = new T.Vector3();
  return () => {
    const box = new T.Box3();
    for (const item of items) {
      const { mesh, transform, box: local } = item;
      if (local.isEmpty() || !transform.equals(mesh.matrixWorld)) {
        transform.copy(mesh.matrixWorld);
        local.makeEmpty();
        for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
          mesh.getVertexPosition(i, point);
          local.expandByPoint(point.applyMatrix4(transform));
        }
      }
      box.union(local);
    }
    return box.isEmpty() ? null : box;
  };
}

const axes = [
  { axis: "y", bit: 2, key: "L", name: "Length", color: "#67e4c6" },
  { axis: "x", bit: 1, key: "W", name: "Width", color: "#ffad69" },
  { axis: "z", bit: 4, key: "H", name: "Height", color: "#8fbcff" },
] as const;

type Label = { x: number; y: number };
type Mark = { path: string; label?: Label };
type Diagram = { values: string[]; marks: (Mark | null)[] };

// Project all eight corners. For each dimension pick a silhouette edge
// with space for a parallel dimension line on the outside of the part.
function project(
  box: T.Box3,
  camera: T.Camera,
  clip: T.Matrix4,
  w: number,
  h: number,
  toolbar: number,
): Diagram {
  const { min, max } = box;
  const size = box.getSize(new T.Vector3());
  // Remove Float32 mesh noise near rounding boundaries before formatting
  // so preset dimensions agree with the numeric body controls.
  const values = axes.map(({ axis }) =>
    Number(size[axis].toFixed(4)).toFixed(2),
  );
  const vertices = Array.from({ length: 8 }, (_, i) =>
    new T.Vector4(
      i & 1 ? max.x : min.x,
      i & 2 ? max.y : min.y,
      i & 4 ? max.z : min.z,
    ).applyMatrix4(clip),
  );
  if (vertices.some((p) => p.w <= 0)) return { values, marks: [] };
  const corners = vertices.map(
    (p) => new T.Vector2(((p.x / p.w + 1) * w) / 2, ((1 - p.y / p.w) * h) / 2),
  );
  const direction = camera.getWorldDirection(new T.Vector3());
  const used: Label[] = [];
  const marks = axes.map(({ axis, bit }) => {
    // In an end-on view perspective can make the hidden axis look sizeable.
    if (Math.abs(direction[axis]) > 0.985 || size[axis] < 0.001) return null;
    let best: { i: number; normal: T.Vector2; score: number } | undefined;
    for (let i = 0; i < 8; i++) {
      if (i & bit) continue;
      const a = corners[i],
        b = corners[i | bit];
      const length = a.distanceTo(b);
      if (!Number.isFinite(length) || length < 6) continue;
      const n = new T.Vector2(a.y - b.y, b.x - a.x).normalize();
      const offsets = corners.map((p) => p.dot(n) - a.dot(n));
      if (Math.max(...offsets) > 0.01) {
        if (Math.min(...offsets) < -0.01) continue;
        n.negate();
      }
      const mid = a.clone().lerp(b, 0.5).addScaledVector(n, 23);
      const room = Math.min(
        mid.x - 42,
        w - mid.x - 42,
        mid.y - toolbar - 13,
        h - mid.y - 48,
      );
      const score = Math.min(18, room) + 0.04 * length;
      if (!best || score > best.score) best = { i, normal: n, score };
    }
    if (!best) return null;
    const { i, normal: n } = best;
    const a = corners[i],
      b = corners[i | bit];
    const length = a.distanceTo(b);
    const offset = w < 490 ? 14 : 22;
    const at = (t: number, d: number) =>
      a.clone().lerp(b, t).addScaledVector(n, d);
    const line = (a: T.Vector2, b: T.Vector2) =>
      `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
    let path = line(at(0, offset), at(1, offset));
    for (const end of [0, 1]) path += line(at(end, 2), at(end, offset + 5));
    // Major divisions form a 1, 2, 5 series in actual millimetres.
    const ideal = (size[axis] * 44) / length;
    const decade = 10 ** Math.floor(Math.log10(ideal));
    const major = [1, 2, 5, 10].find((m) => m * decade >= ideal)! * decade;
    const count = (size[axis] * 5) / major;
    for (let j = 1; j < Math.min(count, 400); j++) {
      // Equal millimetre intervals get closer together with distance.
      const t = j / count;
      const depth = t * vertices[i | bit].w;
      const projected = depth / ((1 - t) * vertices[i].w + depth);
      path += line(
        at(projected, offset),
        at(projected, offset - (j % 5 ? 3 : 7)),
      );
    }
    let label: Label | undefined;
    const positions = [0.5, 0.32, 0.68].map((t) =>
      at(t, offset + 14 + Math.abs(n.x) * 27),
    );
    // A vertical edge near a screen boundary has room above or below it.
    if (Math.abs(n.x) > 0.8) {
      for (const t of [0, 1]) {
        const p = at(t, offset);
        p.x = T.MathUtils.clamp(p.x, 44, w - 44);
        p.y += Math.sign(p.y - (a.y + b.y) / 2) * 18;
        positions.push(p);
      }
    }
    for (const { x, y } of positions) {
      if (
        x < 44 ||
        x > w - 44 ||
        y < toolbar + 12 ||
        y > h - 48 ||
        used.some((p) => Math.abs(p.x - x) < 88 && Math.abs(p.y - y) < 25)
      )
        continue;
      label = { x, y };
      used.push(label);
      break;
    }
    return { path, label };
  });
  return { values, marks };
}

export type RulerHandle = {
  draw: (camera: T.Camera, box: T.Box3 | null) => void;
};
export function Rulers({
  target,
  ref,
}: {
  target: Measure;
  ref: Ref<RulerHandle>;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [diagram, set] = useState<Diagram | null>(null);
  const previous = useRef({
    matrix: new T.Matrix4(),
    box: new T.Box3(),
    w: 0,
    h: 0,
    toolbar: 0,
  });
  useImperativeHandle(
    ref,
    () => ({
      draw(camera, box) {
        const el = svg.current;
        if (!el) return;
        const last = previous.current;
        if (!box) {
          if (!last.box.isEmpty()) {
            last.box.makeEmpty();
            set(null);
          }
          return;
        }
        const w = el.clientWidth,
          h = el.clientHeight;
        const tools = el.parentElement
          ?.previousElementSibling as HTMLElement | null;
        const toolbar = tools ? tools.offsetTop + tools.offsetHeight : 0;
        const matrix = new T.Matrix4().multiplyMatrices(
          camera.projectionMatrix,
          camera.matrixWorldInverse,
        );
        if (
          !w ||
          !h ||
          (last.box.equals(box) &&
            last.matrix.equals(matrix) &&
            last.w === w &&
            last.h === h &&
            last.toolbar === toolbar)
        )
          return;
        previous.current = { matrix, box, w, h, toolbar };
        set(project(box, camera, matrix, w, h, toolbar));
      },
    }),
    [],
  );
  return (
    <>
      <svg className="rulerOverlay" ref={svg} aria-hidden="true">
        {diagram?.marks.map((mark, i) => {
          if (!mark) return null;
          const { color, key } = axes[i];
          return (
            <g key={key} data-axis={key}>
              <path
                d={mark.path}
                fill="none"
                stroke={color}
                strokeWidth="1.4"
              />
              {mark.label && (
                <g transform={`translate(${mark.label.x},${mark.label.y})`}>
                  <rect
                    x="-40"
                    y="-10"
                    width="80"
                    height="20"
                    rx="5"
                    fill="#0b141ef2"
                    stroke={color}
                    strokeOpacity=".6"
                  />
                  <text fill={color} textAnchor="middle" y="4">
                    {key} {diagram.values[i]}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
      {diagram && (
        <div
          className="rulerReadout"
          role="group"
          aria-label={target + " dimensions in millimetres"}
        >
          <span>{target}</span>
          {axes.map(({ key, name, axis, color }, i) => (
            <b
              key={key}
              title={name + " · " + axis.toUpperCase() + " axis"}
              style={{ color }}
            >
              {key} {diagram.values[i]}
            </b>
          ))}
          <span>mm</span>
        </div>
      )}
    </>
  );
}
