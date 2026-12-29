import init, { type Manifold, type CrossSection } from "manifold-3d";
import wasm from "manifold-3d/manifold.wasm?url";
import * as T from "three";

const api = await init(
  import.meta.env.SSR ? undefined : { locateFile: () => wasm },
);
api.setup();
const M = api.Manifold;

// Manifold solids own WASM allocations. Only copied Three buffers escape this scope.
export function cad<R>(build: (tools: ReturnType<typeof toolsFor>) => R): R {
  const pool: (Manifold | CrossSection)[] = [];
  try {
    return build(toolsFor(pool));
  } finally {
    for (const s of pool.reverse()) s.delete();
  }
}
function toolsFor(pool: (Manifold | CrossSection)[]) {
  function own<T extends Manifold | CrossSection>(s: T) {
    pool.push(s);
    return s;
  }
  const shift = (s: Manifold, x: number, y: number, z: number) =>
    own(s.translate(x, y, z));
  const rotate = (s: Manifold, x: number, y = 0, z = 0) =>
    own(s.rotate(x, y, z));
  const box = (w: number, l: number, h: number, x = 0, y = 0, z = 0) =>
    shift(own(M.cube([w, l, h], true)), x, y, z + h / 2);
  const cylinder = (d: number, h: number, x = 0, y = 0, z = 0) =>
    shift(own(M.cylinder(h, d / 2, d / 2, 32)), x, y, z);
  function fromSkin(g: T.BufferGeometry) {
    const triVerts = new Uint32Array(g.index!.array);
    const faceID = Uint32Array.from(
      { length: triVerts.length / 3 },
      (_, i) => i + 100000,
    );
    return own(
      new M(
        new api.Mesh({
          numProp: 3,
          vertProperties: new Float32Array(g.attributes.position.array),
          triVerts,
          faceID,
        }),
      ),
    );
  }
  function geometry(s: Manifold, skin?: T.BufferGeometry) {
    const m = s.getMesh(),
      g = new T.BufferGeometry();
    if (!m.triVerts.length) throw Error("Empty mount solid");
    g.setAttribute(
      "position",
      new T.BufferAttribute(m.vertProperties.slice(), 3),
    );
    if (skin) {
      const groups = [[], [], []] as number[][],
        ids = new Uint8Array(skin.index!.count / 3);
      for (const group of skin.groups)
        ids.fill(
          group.materialIndex ?? 0,
          group.start / 3,
          (group.start + group.count) / 3,
        );
      for (let i = 0; i < m.triVerts.length; i += 3) {
        const mat = ids[m.faceID[i / 3] - 100000] ?? 2;
        groups[mat].push(m.triVerts[i], m.triVerts[i + 1], m.triVerts[i + 2]);
      }
      let start = 0;
      groups.forEach((indices, i) => {
        g.addGroup(start, indices.length, i);
        start += indices.length;
      });
      g.setIndex(groups.flat());
    } else g.setIndex(new T.BufferAttribute(m.triVerts.slice(), 1));
    g.computeVertexNormals();
    return g;
  }
  const hull = (...items: Manifold[]) => own(M.hull(items));
  const intersect = (a: Manifold, b: Manifold) => own(a.intersect(b));
  const scale = (s: Manifold, x: number, y: number, z: number) =>
    own(s.scale([x, y, z]));
  const union = (...items: Manifold[]) => own(M.union(items));
  const cut = (s: Manifold, ...items: Manifold[]) =>
    own(M.difference([s, ...items]));
  function shoe(
    w: number,
    l: number,
    height: (x: number, y: number) => number,
    tilt: number,
  ) {
    const base = own(box(w, l, 1).refine(4));
    return own(
      base.warp((p) => {
        const low = p[1] * tilt;
        p[2] = low + p[2] * (height(p[0], p[1]) - low);
      }),
    );
  }
  return {
    polygon: (p: [number, number][]) =>
      own(api.CrossSection.ofPolygons(p, "EvenOdd")),
    offset: (p: CrossSection, d: number) =>
      own(own(p.offset(d, "Round", 2, 24)).simplify(0.002)),
    simplify: (p: CrossSection, tolerance: number) =>
      own(p.simplify(tolerance)),
    clean: (s: Manifold) => own(s.simplify(0.002)),
    subtract: (p: CrossSection, q: CrossSection) => own(p.subtract(q)),
    prism: (p: CrossSection, h: number) => own(p.extrude(h)),
    hull,
    intersect,
    scale,
    shoe,
    fromSkin,
    box,
    cylinder,
    geometry,
    rotate,
    shift,
    cut,
    union,
  };
}
