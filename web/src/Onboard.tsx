import { useLayoutEffect, useRef } from "react";
import * as T from "three";
import { paintCourse, type Course } from "./course";
import { definition, type Placement } from "./parts";
import { positionPart } from "./placement";
import { hardwareScale, rad, type LabProps } from "./vehicle";
import { referenceVehicle, referenceLayout } from "./scaling";
import { formulaVisuals } from "./formulaParts";
import { skin } from "./skin";

type Pose = { x: number; y: number; a: number };
type View = { lab: LabProps; pose: Pose; mount?: Placement };

// Assembly coordinates are mm from the front axle. The track uses metres
// from the car midpoint, with positive Y pointing down the overhead map.
export function cameraMount(lab: LabProps, mount?: Placement) {
  const { v, workshop } = lab;
  const frame = new T.Object3D();
  if (!mount) {
    frame.position.set(
      0,
      (-v.wheelbase * v.cabin) / 100 + v.cameraSize * 0.87,
      v.roof + 4 * hardwareScale(v) + v.cameraSize / 2,
    );
  } else {
    const size = definition(lab, mount.part).values.cameraSize;
    frame.position.set(0, size / 2, size / 2);
    const parent = new T.Object3D();
    // Placement parents precede their children in a validated assembly.
    let id: string | undefined = mount.id;
    for (let i = workshop.placements.length - 1; i >= 0 && id; i--) {
      const p = workshop.placements[i];
      if (p.id !== id) continue;
      positionPart(parent, p, definition(lab, p.part));
      parent.updateMatrix();
      frame.applyMatrix4(parent.matrix);
      id = p.parent;
    }
  }
  frame.position.y += v.wheelbase / 2;
  frame.position.multiplyScalar(0.001);
  return frame;
}

export function aimCamera(
  camera: T.PerspectiveCamera,
  frame: T.Object3D,
  pose: Pose,
  lab: LabProps,
  aspect: number,
) {
  const { cameraYaw, cameraPitch, cameraRoll, cameraFov } = lab.v;
  camera.quaternion.setFromAxisAngle(
    new T.Vector3(0, 0, 1),
    -Math.PI / 2 - pose.a,
  );
  camera.position.copy(frame.position).applyQuaternion(camera.quaternion);
  camera.position.x += pose.x;
  camera.position.y -= pose.y;
  camera.quaternion.multiply(frame.quaternion);
  camera.rotateZ(-cameraYaw * rad);
  camera.rotateX(Math.PI / 2 + cameraPitch * rad);
  camera.rotateZ(-cameraRoll * rad);
  camera.aspect = aspect;
  camera.fov = (2 * Math.atan(Math.tan((cameraFov * rad) / 2) / aspect)) / rad;
  camera.updateProjectionMatrix();
}

function paintTexture(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d")!);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

// Build the indoor circuit once. All views share the same grid, start line,
// cone centres and course markings.
function circuit(course: Course) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x293544);
  scene.fog = new T.FogExp2(0x526177, 0.039 / course.scale);
  scene.add(new T.HemisphereLight(0xffffff, 0xa4bada, 1.8));
  const sun = new T.DirectionalLight(0xfff3dc, 2);
  sun.position.set(-3, -2, 6);
  scene.add(sun);
  const track = new T.Group();
  track.scale.setScalar(course.scale);
  scene.add(track);
  const { cones } = course;
  const floor = paintTexture(3072, 1920, (ctx) => {
    ctx.setTransform(192, 0, 0, 192, 1536, 960);
    paintCourse(ctx, course, true);
    for (const [x, y] of cones) {
      const shade = ctx.createRadialGradient(
        x,
        y,
        0,
        x + 0.045,
        y - 0.035,
        0.22,
      );
      shade.addColorStop(0, "#101722ed");
      shade.addColorStop(1, "#10172200");
      ctx.fillStyle = shade;
      ctx.fillRect(x - 0.3, y - 0.3, 0.6, 0.6);
    }
  });
  track.add(
    new T.Mesh(
      new T.PlaneGeometry(16, 10),
      new T.MeshBasicMaterial({ map: floor }),
    ),
  );
  const orange = new T.MeshStandardMaterial({ color: 0xff5914 });
  const white = new T.MeshStandardMaterial({ color: 0xf8fcff });
  const dark = new T.MeshStandardMaterial({ color: 0x202c39 });
  const lamp = new T.MeshBasicMaterial({ color: 0xedfbff });
  const base = new T.BoxGeometry(0.19, 0.19, 0.019);
  const ribbons = [
    [0.019, 0.09, orange],
    [0.09, 0.128, white],
    [0.128, 0.194, orange],
    [0.194, 0.216, white],
    [0.216, 0.255, orange],
  ] as const;
  const radius = (z: number) => 0.086 - 0.28 * z;
  const layers = ribbons.map(([a, b, material]) => ({
    geo: new T.CylinderGeometry(
      radius(b),
      radius(a),
      b - a,
      24,
      1,
      a !== 0.216,
    ).rotateX(Math.PI / 2),
    material,
    z: (a + b) / 2,
  }));
  for (const [x, y] of cones) {
    const foot = new T.Mesh(base, dark);
    foot.position.set(x, -y, 0.0095);
    track.add(foot);
    for (const { geo, material, z } of layers) {
      const band = new T.Mesh(geo, material);
      band.position.set(x, -y, z);
      track.add(band);
    }
  }
  const wall = paintTexture(1536, 768, (ctx) => {
    const shade = ctx.createLinearGradient(0, 0, 0, 768);
    shade.addColorStop(0, "#17212c");
    shade.addColorStop(0.72, "#657891");
    shade.addColorStop(1, "#152536");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 1536, 768);
    ctx.fillStyle = "#142433";
    ctx.fillRect(0, 310, 1536, 286);
    ctx.fillStyle = "#f68142";
    ctx.fillRect(0, 583, 1536, 13);
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = "#95b3c4";
      ctx.fillRect(128 * i + 5, 94, 118, 158);
      ctx.fillStyle = "#d4eaf4";
      ctx.fillRect(128 * i + 5, 94, 118, 12);
      ctx.fillStyle = i % 2 ? "#ef6936" : "#eff6fa";
      ctx.fillRect(i * 128, 695, 128, 73);
    }
    ctx.fillStyle = "#e3eef7";
    ctx.font = "italic 800 96px sans-serif";
    ctx.fillText("RC WORKBENCH", 110, 485);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i === 0 ? "#f68142" : "#54d4c2";
      const x = 1090 + i * 118;
      ctx.beginPath();
      ctx.moveTo(x, 365);
      ctx.lineTo(x + 70, 365);
      ctx.lineTo(x + 133, 448);
      ctx.lineTo(x + 70, 531);
      ctx.lineTo(x, 531);
      ctx.lineTo(x + 63, 448);
      ctx.fill();
    }
  });
  wall.wrapS = T.RepeatWrapping;
  wall.repeat.x = 2;
  const siding = new T.MeshBasicMaterial({ map: wall });
  for (const sign of [-1, 1]) {
    for (const end of [false, true]) {
      const panel = new T.Mesh(new T.PlaneGeometry(end ? 10 : 16, 3), siding);
      panel.rotation.set(
        Math.PI / 2,
        0,
        end ? (-sign * Math.PI) / 2 : sign > 0 ? 0 : Math.PI,
        "ZXY",
      );
      panel.position.set(end ? sign * 8 : 0, end ? 0 : sign * 5, 1.5);
      track.add(panel);
    }
  }
  const ceiling = new T.Mesh(new T.BoxGeometry(16, 10, 0.1), dark);
  ceiling.position.z = 3.05;
  track.add(ceiling);
  for (let i = -7; i <= 7; i += 2) {
    const beam = new T.Mesh(new T.BoxGeometry(0.12, 10, 0.15), dark);
    beam.position.set(i, 0, 2.89);
    track.add(beam);
    for (const side of [-1, 1]) {
      const strip = new T.Mesh(new T.BoxGeometry(0.12, 3.6, 0.035), lamp);
      strip.position.set(i, side * 2.3, 2.8);
      track.add(strip);
    }
  }
  return { scene, floor, wall };
}

function createView(renderer: T.WebGLRenderer, course: Course, lab: LabProps) {
  const { scene, floor, wall } = circuit(course);
  const camera = new T.PerspectiveCamera(60, 1, 0.001, 40 * course.scale);
  const unit = hardwareScale(lab.v);
  // Bake the window and paint colours into one draw call for the hood view.
  const body = skin(referenceLayout(lab.g, unit), referenceVehicle(lab.v));
  const geo = body.toNonIndexed();
  body.dispose();
  const colours = [lab.v.paint, "#203748", "#1c242c"].map(
    (c) => new T.Color(c),
  );
  const tint = new T.BufferAttribute(
    new Float32Array(geo.attributes.position.count * 3),
    3,
  );
  for (const group of geo.groups) {
    const c = colours[group.materialIndex ?? 0];
    for (let i = group.start; i < group.start + group.count; i++)
      tint.setXYZ(i, c.r, c.g, c.b);
  }
  geo.setAttribute("color", tint);
  const shell = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.36 }),
  );
  shell.scale.setScalar(unit / 1000);
  const car = new T.Group();
  shell.position.y = lab.v.wheelbase / 2000;
  car.add(shell);
  if (lab.v.bodyStyle === "Formula 1") {
    for (const { geo, color } of formulaVisuals(referenceVehicle(lab.v)))
      shell.add(
        new T.Mesh(
          geo,
          new T.MeshStandardMaterial({ color, side: T.DoubleSide }),
        ),
      );
  }
  scene.add(car);
  return {
    draw({ lab, pose, mount }: View) {
      const canvas = renderer.domElement;
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      if (canvas.width !== w || canvas.height !== h)
        renderer.setSize(w, h, false);
      car.position.set(pose.x, -pose.y, 0);
      car.rotation.z = -Math.PI / 2 - pose.a;
      // A manually mounted camera may sit inside the shell.
      shell.visible = !mount;
      aimCamera(camera, cameraMount(lab, mount), pose, lab, w / h);
      renderer.render(scene, camera);
    },
    dispose() {
      floor.dispose();
      wall.dispose();
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
      renderer.dispose();
    },
  };
}

export default function Onboard(
  props: View & { course: Course; unavailable: () => void },
) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const active = useRef<ReturnType<typeof createView> | null>(null);
  useLayoutEffect(() => {
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({
        canvas: canvas.current!,
        antialias: true,
      });
    } catch {
      latest.current.unavailable();
      return;
    }
    const view = createView(renderer, props.course, latest.current.lab);
    active.current = view;
    const observer = new ResizeObserver(() => view.draw(latest.current));
    observer.observe(canvas.current!);
    return () => {
      observer.disconnect();
      active.current = null;
      view.dispose();
    };
  }, [props.course]);
  useLayoutEffect(() => active.current?.draw(props));
  return (
    <canvas
      ref={canvas}
      className="onboardCanvas"
      aria-label="Onboard camera view"
    />
  );
}
