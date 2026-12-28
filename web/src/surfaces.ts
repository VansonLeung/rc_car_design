import * as T from "three";
import type { Component } from "./parts";

// Deterministic greyscale tiles. The base colour tints the pattern and
// the luminance also supplies the bump map, without changing the solid.
function sampleTexture(name: string) {
  const size = 256,
    data = new Uint8Array(size * size * 4);
  let seed = 1729;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let y = 0; y < size; y++) {
    const grain = noise();
    for (let x = 0; x < size; x++) {
      const i = (x + y * size) * 4;
      let intensity = 1;
      if (name === "Carbon weave") {
        const u = x / 32,
          v = y / 32;
        const over = (Math.floor(u) + Math.floor(v)) % 4 < 2;
        const strand = over ? u : v;
        const crown = Math.sin(Math.PI * (strand % 1));
        intensity =
          (over ? 0.99 : 0.67) * (0.54 + 0.46 * crown) +
          0.055 * Math.cos(14 * Math.PI * strand);
      } else if (name === "Brushed metal") {
        intensity =
          0.67 +
          0.24 * grain +
          0.09 * noise() +
          0.04 * Math.sin(((x + 2 * y) * Math.PI) / 64);
      } else if (name === "Rubber") {
        intensity = 0.65 + 0.34 * noise();
      } else if (name === "Print layers") {
        intensity =
          0.66 +
          0.33 * Math.sqrt(Math.sin(Math.PI * ((y % 16) / 16))) +
          0.02 * noise();
      }
      data[i] =
        data[i + 1] =
        data[i + 2] =
          Math.round(Math.min(intensity, 1) * 255);
      data[i + 3] = 255;
    }
  }
  const texture = new T.DataTexture(data, size, size);
  texture.needsUpdate = true;
  return texture;
}

// Generated solids and imported STL files have different (or missing) UVs.
// Project each face in part coordinates, so tile size is in millimetres.
export function projectSurface(mesh: T.Mesh, size: number, angle: number) {
  let geo = mesh.geometry;
  if (geo.index) {
    const original = geo;
    geo = mesh.geometry = original.toNonIndexed();
    original.dispose();
  }
  const p = geo.getAttribute("position"),
    uv = new Float32Array(2 * p.count);
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  const co = Math.cos((angle * Math.PI) / 180) / size,
    si = Math.sin((angle * Math.PI) / 180) / size;
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    b.cross(c);
    const x = Math.abs(b.x),
      y = Math.abs(b.y),
      z = Math.abs(b.z);
    const top = z >= x && z >= y;
    for (let j = i; j < i + 3; j++) {
      const u = !top && x >= y ? p.getY(j) : p.getX(j);
      const v = top ? p.getY(j) : p.getZ(j);
      uv[j * 2] = u * co + v * si;
      uv[j * 2 + 1] = v * co - u * si;
    }
  }
  geo.setAttribute("uv", new T.BufferAttribute(uv, 2));
}

// Share textures across linked placements and rebuilds of the moving chassis.
// Each viewport releases unused maps after changing profiles or parts.
export class SurfaceMaps {
  private maps = new Map<string, T.Texture>();
  private used = new Set<string>();
  constructor(
    private refresh: () => void,
    private fail: () => void,
  ) {}
  get(item: Component) {
    const custom = item.texture === "Custom image";
    const key = custom ? item.textureImage : item.texture;
    if (!key || key === "Plain") return;
    if (custom && !/^data:image\/(?:png|jpeg|webp);base64,/.test(key)) return;
    this.used.add(key);
    const cached = this.maps.get(key);
    if (cached) return cached;
    const tex = custom
      ? new T.TextureLoader().load(
          key,
          (t) => {
            if (this.maps.get(key) !== t) return;
            t.repeat.y = t.image.width / t.image.height;
            this.refresh();
          },
          undefined,
          () => {
            if (this.maps.has(key)) this.fail();
          },
        )
      : sampleTexture(key);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.generateMipmaps = true;
    tex.magFilter = T.LinearFilter;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.anisotropy = 4;
    this.maps.set(key, tex);
    return tex;
  }
  prune() {
    for (const [k, t] of this.maps)
      if (!this.used.has(k)) {
        t.dispose();
        this.maps.delete(k);
      }
    this.used.clear();
  }
  dispose() {
    this.used.clear();
    this.prune();
  }
}

export function applySurface(
  mesh: T.Mesh,
  material: T.MeshStandardMaterial,
  item: Component,
  maps?: SurfaceMaps,
) {
  material.roughness =
    item.finish === "Metal" ? 0.27 : item.finish === "Matte" ? 0.91 : 0.52;
  material.metalness = item.finish === "Metal" ? 0.72 : 0.12;
  material.opacity *= item.opacity / 100;
  if (material.opacity < 1) {
    material.transparent = true;
    material.depthWrite = false;
  }
  const texture = maps?.get(item);
  if (!texture) return;
  projectSurface(mesh, item.textureSize, item.textureAngle);
  material.map = texture;
  if (item.texture === "Custom image") material.color.set(0xffffff);
  if (item.textureRelief > 0) {
    material.bumpMap = texture;
    material.bumpScale = item.textureRelief * 0.002;
  }
}

export async function textureImage(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 12_000_000
  )
    throw Error("Choose a PNG, JPEG or WebP image up to 12 MB.");
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1024 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/webp", 0.9);
    if (data.length > 1600000) throw Error("Choose a smaller texture image.");
    return data;
  } finally {
    image.close();
  }
}
