import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { SVGRenderer } from "three/examples/jsm/renderers/SVGRenderer.js";
import { useLayoutEffect, useRef, useState } from "react";
import { Scan, Box, Move3D } from "lucide-react";
import { bar, deck, imported, shell } from "./fabrication";
import { servo, drive, rad, type LabProps } from "./vehicle";
import type { Point } from "./model";

type SceneOptions = {
  lab: LabProps;
  body: boolean;
  explode: number;
  opacity: number;
  selected: number;
  hardware: boolean;
};
const dark = 0x1e2835,
  carbon = 0x303b48,
  steel = 0xa6b4c1,
  orange = 0xff772f,
  teal = 0x37b6b3;
function build(
  { lab, body, explode: e, opacity, selected, hardware }: SceneOptions,
  meshes: Map<string, T.BufferGeometry>,
) {
  const { v, g, command, rows } = lab,
    car = new T.Group();
  const paint = (color: T.ColorRepresentation) =>
    new T.MeshStandardMaterial({
      color,
      roughness: 0.54,
      metalness: 0.19,
      flatShading: true,
    });
  function part(
    geometry: T.BufferGeometry,
    color: T.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    root = car,
  ) {
    const m = new T.Mesh(geometry, paint(color));
    m.position.set(x, y, z);
    root.add(m);
    return m;
  }
  const box = (
    w: number,
    l: number,
    h: number,
    x: number,
    y: number,
    z: number,
    color: T.ColorRepresentation,
    root = car,
  ) => part(new T.BoxGeometry(w, l, h), color, x, y, z, root);
  const cyl = (
    r: number,
    l: number,
    x: number,
    y: number,
    z: number,
    color: T.ColorRepresentation,
    root = car,
    n = 32,
  ) => {
    const m = part(new T.CylinderGeometry(r, r, l, n), color, x, y, z, root);
    m.rotation.x = Math.PI / 2;
    return m;
  };
  const axle = (
    r: number,
    l: number,
    x: number,
    y: number,
    z: number,
    color: T.ColorRepresentation,
    root = car,
    n = 32,
  ) => {
    const m = cyl(r, l, x, y, z, color, root, n);
    m.rotation.set(0, 0, Math.PI / 2);
    return m;
  };
  const rod = (a: Point, b: Point, z: number, c: number) => {
    const l = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (l > v.screw + 0.5)
      part(bar(l, v.screw), c, a[0], a[1], z).rotation.z = Math.atan2(
        b[1] - a[1],
        b[0] - a[0],
      );
    for (const pt of [a, b]) cyl(1.3, 5, pt[0], pt[1], z + 1.5, steel, car, 10);
  };
  const h = v.clearance + v.thickness,
    R = g.diameter / 2,
    L = v.wheelbase,
    w = v.deck / 2;
  part(deck(v), carbon, 0, 0, v.clearance);
  const s = servo(v, g, command, rows),
    p = s.pose,
    driveInfo = drive(v, g, 0);
  // Crossmembers and axle carriers show the mechanical interfaces.
  const beamZ = h + 3 + e * 0.3;
  const nose = Math.min(g.railMax, 42);
  box(Math.min(v.bodyW * 0.73, g.pivot * 1.7), 10, 8, 0, nose, beamZ, carbon);
  box(
    Math.min(v.bodyW * 0.7, g.pivot * 1.62),
    5,
    4,
    0,
    nose + 6,
    beamZ + 2,
    dark,
  );
  box(w * 1.8, 9, 4, 0, -L + 16, h + 2 + e * 0.25, carbon);
  for (const sign of [-1, 1]) {
    const railX = (sign < 0 ? g.leftX : g.rightX) + g.railWidth / 2;
    box(
      g.railWidth,
      g.railMax - g.railMin,
      6,
      railX,
      (g.railMin + g.railMax) / 2,
      h + 3 + e * 0.3,
      teal,
    );
    for (const y of [g.railMin + 4, g.railMax - 4])
      cyl(1.7, 1, railX, y, h + 6 + e * 0.3, steel, car, 8);
    box(8, 30, 5, sign * (w - 9), -L + 8, h + 3 + e * 0.25, carbon);
    box(
      7,
      13,
      Math.max(6, R - h + 2),
      sign * (w - 9),
      -L,
      (R + h + 2) / 2 + e * 0.25,
      carbon,
    );
    axle(9, 8, sign * (w - 9), -L, R + e * 0.25, 0x475669);
    axle(6, 9, sign * (w - 9), -L, R + e * 0.25, steel);
    box(5, L - 80, 5, sign * (w - 4), -L * 0.5, h + 2.5, 0x475669);
    for (const y of [-L + 43, -38])
      cyl(v.screw * 0.85, 2, sign * (w - 7), y, h + 1 + e * 0.5, steel, car, 6);
  }
  if (hardware) {
    const z = h + e,
      sz = z + v.servoH;
    box(
      v.servoW,
      v.servoD,
      v.servoH,
      v.servoX + v.servoW / 4,
      v.servoY,
      z + v.servoH / 2,
      0x21496b,
    );
    box(
      v.servoW + 6,
      v.servoD,
      2,
      v.servoX + v.servoW / 4,
      v.servoY,
      sz - 5,
      0x192c40,
    );
    cyl(5, 4, v.servoX, v.servoY, sz + 2, steel);
    rod([v.servoX, v.servoY], [s.x, s.y], sz + 4, 0x51a4eb);
    rod([s.x, s.y], [s.rack, s.tipY], sz + 7, s.error ? 0xe25546 : steel);
    const rackZ = R + 8 + e;
    box(g.rack * 2 + 5, 5, 4, s.rackPosition, g.rackY, rackZ, orange);
    cyl(
      1.6,
      Math.abs(sz + 7 - rackZ) + 4,
      s.rackPosition,
      g.rackY,
      (sz + 7 + rackZ) / 2,
      steel,
    );
    const wheel = (sign: number, x: number, y: number, a: number) => {
      const root = new T.Group();
      root.position.set(x + sign * e * 0.46, y, R);
      root.rotation.z = a * rad;
      car.add(root);
      axle(R, g.width, 0, 0, 0, 0x151c24, root, 48);
      for (const s of [-1, 1]) {
        axle(R * 0.72, g.width * 0.07, s * g.width * 0.5, 0, 0, steel, root);
        axle(R * 0.65, g.width * 0.08, s * g.width * 0.51, 0, 0, dark, root);
        for (let j = 0; j < 6; j++) {
          const t = (j * Math.PI) / 3;
          box(
            1.6,
            R * 0.6,
            2.9,
            s * g.width * 0.57,
            R * 0.34 * Math.cos(t),
            R * 0.34 * Math.sin(t),
            0x8497a7,
            root,
          ).rotation.x = t;
        }
        axle(R * 0.19, 2.6, s * g.width * 0.6, 0, 0, orange, root, 8);
      }
      for (let j = 0; j < 24; j++) {
        const t = (j * Math.PI) / 12;
        box(
          g.width * 0.93,
          1.5,
          0.65,
          0,
          R * Math.cos(t),
          R * Math.sin(t),
          0x30373c,
          root,
        ).rotation.x = t;
      }
    };
    for (const sign of [-1, 1]) {
      const wh = (p?.wheels ?? p?.preview)?.[sign === 1 ? 1 : 0];
      wheel(
        sign,
        wh?.centre[0] ?? sign * (g.pivot + g.offset),
        wh?.centre[1] ?? 0,
        wh?.angle ?? 0,
      );
      wheel(sign, (sign * v.track) / 2, -L, 0);
      const px = sign * g.pivot;
      box(Math.abs(px), 9, 4, px / 2, 0, h + 8 + e * 0.5, carbon);
      box(
        9,
        6,
        Math.max(3, rackZ - h - 2),
        sign * g.rack * 0.5,
        g.rackY,
        (rackZ + h - 2) / 2,
        carbon,
      );
      box(
        8,
        Math.abs(g.rackY) + 8,
        6,
        sign * g.rack * 0.5,
        g.rackY / 2,
        h + 3 + e * 0.3,
        carbon,
      );
      box(11, 10, 8, px, 0, R + e * 0.5, 0x475669);
      cyl(3, Math.max(2, R + 6 - h), px, 0, (R + 6 + h) / 2 + e * 0.5, steel);
      if (wh) {
        rod([px, 0], wh.hole, rackZ - 3, orange);
        rod(
          wh.rodEnd ?? wh.hole,
          [s.rackPosition + sign * g.rack, g.rackY],
          rackZ + 2,
          steel,
        );
      }
    }
    axle(3, v.track, 0, -L, R, steel);
    axle(12, 25, 0, -L, R, 0x243744);
    const my = -L + driveInfo.separation,
      mz = R + v.motorZ + e;
    axle(v.motorD / 2, v.motorL, 20 - v.motorL / 2, my, mz, 0x475564);
    for (let i = 0; i < 8; i++)
      axle(v.motorD / 2 + 0.5, 1, 17 - v.motorL * 0.115 * i, my, mz, dark);
    axle(2, 16, 26, my, mz, steel);
    box(3, 27, Math.max(5, mz - z + 7), 21, my, (z + mz + 7) / 2, 0x507081);
    for (const sign of [-1, 1])
      axle(2.4, 4, 21, my + sign * 10, mz, steel, car, 6);
    for (const [n, y, z0, c] of [
      [v.spur, -L, R, 0x637487],
      [v.pinion, my, mz, orange],
    ]) {
      const r = (n * v.module) / 2;
      axle(r, 4, 23, y, z0, c);
      for (let i = 0; i < n; i++) {
        const a = (i * Math.PI * 2) / n;
        box(
          4,
          1.5 * v.module,
          1.5 * v.module,
          23,
          y + r * Math.cos(a),
          z0 + r * Math.sin(a),
          c,
        ).rotation.x = a;
      }
    }
    box(v.packW, v.packL, v.packH, v.packX, v.packY, z + v.packH / 2, 0x243343);
    for (const sign of [-1, 1])
      box(
        v.packW + 1,
        v.packL * 0.1,
        v.packH + 1,
        v.packX,
        v.packY + sign * 0.32 * v.packL,
        z + v.packH / 2,
        0x101820,
      );
    box(v.packW * 0.8, v.packL * 0.32, 1, v.packX, v.packY, z + v.packH, teal);
    const ex = w - 14,
      ey = -L * 0.48;
    box(24, 34, 14, ex, ey, z + 7, 0x1e2835);
    for (let i = 0; i < 10; i++)
      box(1.3, 32, 6, ex - 10 + i * 2.25, ey, z + 16, 0x5198b3);
    for (const sign of [-1, 1]) {
      const curve = new T.CatmullRomCurve3([
        new T.Vector3(
          v.packX + sign * 4,
          v.packY + v.packL * 0.45,
          z + v.packH,
        ),
        new T.Vector3(ex, ey + 40 + sign * 4, z + 32),
        new T.Vector3(ex + sign * 4, ey + 14, z + 15),
      ]);
      part(
        new T.TubeGeometry(curve, 20, 1.2, 7, false),
        sign === 1 ? 0xef533e : 0x0e151d,
        0,
        0,
        0,
      );
    }
  }
  v.parts.forEach((a, i) => {
    const geo = meshes.get(a.stl);
    if (!geo) return;
    const m = part(
      geo,
      i === selected ? 0xffbe67 : 0x8993dd,
      a.x,
      a.y,
      a.z + e,
    );
    m.scale.setScalar(a.scale);
    m.rotation.set(a.roll * rad, a.pitch * rad, a.yaw * rad);
  });
  if (body) {
    const mats = [paint(v.paint), paint(0x182e40), paint(0x202932)];
    for (const m of mats) {
      m.transparent = opacity < 1;
      m.opacity = opacity;
      m.side = T.DoubleSide;
      m.depthWrite = opacity === 1;
    }
    const skin = new T.Mesh(shell(g, v), mats);
    skin.position.z = e * 2;
    car.add(skin);
    const front = v.overhang,
      rear = -L - front,
      sw = v.bodyW,
      bl = e * 2;
    const waist = Math.max(R + v.arch + 7, v.sill + 12);
    const faceH = waist - 8;
    const mid = (-L * v.cabin) / 100;
    for (const sign of [-1, 1]) {
      const f = (sign * sw) / 2;
      // Trim, mirrors, handles and spoiler stay separate from the printable shell.
      if (L > 2 * v.arch + 6) {
        box(4, L - 2 * v.arch - 2, 4, f - sign, -L / 2, v.sill + 1 + bl, dark);
        box(1.4, 14, 2, f, mid - 6, waist - 6 + bl, dark);
        box(15, 3, 3, f, mid + L * 0.225, waist + bl, dark);
        box(9, 10, 5, f + sign * 8, mid + L * 0.225, waist + 2 + bl, v.paint);
      }
      box(3, 9, 12, sign * sw * 0.28, rear + 16, waist + 7 + bl, dark);
      box(2, 14, 6, sign * sw * 0.45, rear + 16, waist + 15 + bl, dark);
    }
    box(sw * 0.9, 12, 2.5, 0, rear + 16, waist + 14 + bl, dark);
    for (let j = 0; j < 4; j++)
      box(sw * 0.26, 2, 0.9, 0, 4 + j * 4, waist + 4 + bl, carbon);
    for (const y of [front + 0.6, rear - 0.6]) {
      const lights = y > 0 ? 0xd9f3ff : 0xe83137;
      for (const sign of [-1, 1]) {
        box(sw * 0.235, 2.2, 9, sign * sw * 0.31, y, faceH - 10 + bl, dark);
        box(sw * 0.2, 3, 4, sign * sw * 0.31, y, faceH - 9 + bl, lights);
        box(sw * 0.12, 2, 7, sign * sw * 0.35, y, v.sill + 14 + bl, dark);
      }
      box(sw * 0.32, 1.5, 8, 0, y, faceH - 10 + bl, 0x111a20);
      box(sw * 0.53, 1.5, 17, 0, y, v.sill + 15 + bl, 0x111a20);
      for (let j = 0; j < 4; j++)
        box(sw * 0.51, 2, 1, 0, y, v.sill + 9 + 4 * j + bl, carbon);
      box(sw * 0.9, 3, 2.5, 0, y, v.sill + 2 + bl, dark);
    }
  }
  return car;
}
function release(obj: T.Object3D) {
  obj.traverse((m) => {
    if (m instanceof T.Mesh || m instanceof T.Line) {
      if (!m.geometry.userData.imported) m.geometry.dispose();
      for (const mat of [m.material].flat()) mat.dispose();
    }
  });
}
type CameraView = "Orbit" | "Top" | "Side" | "Front";
export function CarScene(options: SceneOptions) {
  const mount = useRef<HTMLDivElement>(null);
  // Keep imported vertex buffers across slider changes and steering updates.
  const meshes = useRef(new Map<string, T.BufferGeometry>());
  const [warning, warn] = useState("");
  useLayoutEffect(() => {
    const cache = meshes.current;
    return () => {
      for (const geo of cache.values()) geo.dispose();
      cache.clear();
    };
  }, []);
  useLayoutEffect(() => {
    const parts = options.lab.v.parts,
      cache = meshes.current;
    for (const [key, geo] of cache)
      if (!parts.some((p) => p.stl === key)) {
        geo.dispose();
        cache.delete(key);
      }
    const failed = [];
    for (const p of parts) {
      if (cache.has(p.stl)) continue;
      try {
        const geo = imported(p);
        geo.userData.imported = true;
        cache.set(p.stl, geo);
      } catch {
        failed.push(p.name);
      }
    }
    warn(failed.length ? "Unreadable STL · " + failed.join(", ") : "");
  }, [options.lab.v.parts]);
  const setup = useRef<{
    scene: T.Scene;
    render: () => void;
    reset: (v: CameraView) => void;
  } | null>(null);
  const [view, setView] = useState<CameraView>("Orbit");
  const [fallback, setFallback] = useState(false);
  const { wheelbase: L, overhang, bodyW, roof } = options.lab.v;
  const size = useRef({ L, overhang, bodyW, roof });
  size.current = { L, overhang, bodyW, roof };
  useLayoutEffect(() => {
    const container = mount.current!,
      scene = new T.Scene();
    const camera = new T.PerspectiveCamera(35, 1, 1, 10000);
    camera.up.set(0, 0, 1);
    let renderer: T.WebGLRenderer | SVGRenderer;
    try {
      renderer = new T.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    } catch {
      renderer = new SVGRenderer();
      setFallback(true);
    }
    container.appendChild(renderer.domElement);
    const orbit = new OrbitControls(camera, renderer.domElement);
    const render = () => renderer.render(scene, camera);
    orbit.addEventListener("change", render);
    const hemi = new T.HemisphereLight(0xffffff, 0xa3bace, 1.65);
    hemi.position.set(0, 0, 1);
    scene.add(hemi);
    const sun = new T.DirectionalLight(0xfff0dc, 2.3);
    sun.position.set(100, 200, 420);
    scene.add(sun);
    const fill = new T.DirectionalLight(0xb7defc, 1.8);
    fill.position.set(-300, -120, 200);
    scene.add(fill);
    const grid = new T.GridHelper(1000, 40, 0x465766, 0x25323c);
    grid.rotation.x = Math.PI / 2;
    scene.add(grid);
    let preset: CameraView = "Orbit";
    function reset(v: CameraView) {
      preset = v;
      const { L, overhang, bodyW, roof } = size.current;
      const target = new T.Vector3(0, -L / 2, roof * 0.42);
      const length = L + 2 * overhang;
      const span =
        v === "Top"
          ? Math.max(length, bodyW / camera.aspect)
          : v === "Side"
            ? Math.max(roof, length / camera.aspect)
            : v === "Front"
              ? Math.max(roof, bodyW / camera.aspect)
              : Math.max(length, bodyW, roof * 2);
      const distance =
        v === "Orbit"
          ? (span * 1.84) / Math.min(1, camera.aspect * 0.95)
          : span * 1.97 +
            (v === "Front" ? length : v === "Top" ? roof : bodyW) * 0.5;
      const direction = {
        Orbit: [-0.86, 0.8, 0.98],
        Top: [0, -0.0001, 1],
        Side: [-1, 0, 0],
        Front: [0, 1, 0],
      }[v];
      camera.position
        .copy(target)
        .add(new T.Vector3(...direction).normalize().multiplyScalar(distance));
      orbit.target.copy(target);
      orbit.update();
      render();
    }
    const resize = () => {
      const w = container.clientWidth,
        h = container.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      reset(preset);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();
    setup.current = { scene, render, reset };
    return () => {
      observer.disconnect();
      orbit.dispose();
      release(grid);
      if (renderer instanceof T.WebGLRenderer) renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);
  useLayoutEffect(() => {
    setup.current?.reset(view);
  }, [L, overhang, bodyW]);
  useLayoutEffect(() => {
    const { scene, render } = setup.current!;
    const obj = build(options, meshes.current);
    scene.add(obj);
    render();
    return () => {
      scene.remove(obj);
      release(obj);
    };
  }, [
    options.lab.g,
    options.lab.v,
    options.lab.command,
    options.lab.rows,
    options.body,
    options.explode,
    options.opacity,
    options.hardware,
    options.selected,
  ]);
  return (
    <>
      <div className="sceneTools">
        {(["Orbit", "Top", "Side", "Front"] as CameraView[]).map((a) => (
          <button
            key={a}
            aria-pressed={view === a}
            onClick={() => {
              setView(a);
              setup.current?.reset(a);
            }}
          >
            {a}
          </button>
        ))}
        <button
          aria-label="Reset camera"
          onClick={() => setup.current?.reset(view)}
        >
          <Scan />
        </button>
      </div>
      <div className="scene" ref={mount} />
      {warning && (
        <p role="alert" className="errorBox">
          {warning}
        </p>
      )}
      <div className="sceneHint">
        <Move3D /> Drag to orbit · Scroll to zoom · Right drag to pan{" "}
        {fallback ? " · SVG preview" : ""}
      </div>
    </>
  );
}
