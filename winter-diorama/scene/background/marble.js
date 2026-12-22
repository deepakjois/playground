import * as T from "three/webgpu";
import { group, mesh } from "./geometry.js";
import { tex, random, timber } from "./materials.js";

// Periodic value noise. Each octave wraps independently so that a complete
// tile has continuous value and slope across every boundary.
export function marblePixels(size = 1024, seed = 1281) {
  const rand = random(seed),
    table = Float32Array.from({ length: 65536 }, () => rand() - 0.5);
  const hash = (x, y) => table[((x * 19319) ^ (y * 28403)) & 65535];
  function noise(x, y, n) {
    x *= n;
    y *= n;
    const i = Math.floor(x),
      j = Math.floor(y),
      mask = n - 1;
    let a = x - i,
      b = y - j;
    a *= a * (3 - 2 * a);
    b *= b * (3 - 2 * b);
    const x0 = i & mask,
      x1 = (i + 1) & mask,
      y0 = j & mask,
      y1 = (j + 1) & mask;
    return (
      (1 - b) * ((1 - a) * hash(x0, y0) + a * hash(x1, y0)) +
      b * ((1 - a) * hash(x0, y1) + a * hash(x1, y1))
    );
  }
  const pixels = new Uint8ClampedArray(size * size * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const u = i / size,
        v = j / size;
      const warp =
        0.108 * noise(u + 0.24, v, 4) +
        0.036 * noise(v, u, 16) +
        0.017 * noise(u, v, 32) +
        0.009 * noise(v, u, 64) +
        0.003 * noise(u, v, 256);
      const x = u + warp * 0.74,
        y = v + warp;
      const base = noise(x, y, 4),
        mist = noise(x + 0.13, y, 8),
        cloud =
          noise(x, y, 16) + noise(x, y, 32) * 0.7 + noise(x, y, 64) * 0.42;
      const mineral =
        noise(x, y, 128) + noise(u, v, 256) * 0.7 + noise(u, v, 512) * 0.54;
      const scatter = (rand() + rand() - 1) * 5;
      const vein = Math.abs(
        Math.sin(
          Math.PI *
            (2 * u +
              3 * v +
              warp * 5 +
              0.42 * base +
              0.18 * mist +
              0.046 * cloud +
              0.014 * mineral),
        ),
      );
      const branch = Math.abs(
        noise(x + 0.067, y - 0.19, 8) + 0.15 * cloud + 0.018 * mineral,
      );
      const mask = Math.max(
        0.0,
        0.63 + mist * 0.95 + base * 0.82 + cloud * 0.25,
      );
      const streak =
        mask *
        (32 / (1 + vein * vein * 4400) +
          14 / (1 + vein * vein * 71) +
          18 / (1 + branch * branch * 3200));
      const flecks = Math.max(0, mineral - 0.39) ** 2 * 177;
      const tone =
        13 * base + 17 * mist + 15 * cloud + 10 * mineral + scatter - flecks;
      const rose = noise(x - 0.32, y + 0.21, 8) * 10;
      const k = 4 * (j * size + i);
      pixels[k] = 232 + tone + rose - 1.11 * streak;
      pixels[k + 1] = 216 + tone - rose * 0.12 - 0.88 * streak;
      pixels[k + 2] = 209 + tone - rose * 0.35 - 0.7 * streak;
      pixels[k + 3] = 255;
    }
  return new Uint8Array(pixels.buffer);
}
export function createMarbleTexture({ size = 1024, seed = 1281 } = {}) {
  const t = tex(marblePixels(size, seed), size, size);
  t.name = "Blush marble";
  return t;
}
export function createMarbleMaterial(options = {}) {
  return new T.MeshStandardNodeMaterial({
    name: "Honed marble",
    map: createMarbleTexture(options),
    color: 0xfffcfa,
    roughness: 0.39,
  });
}
// The front corners roll around the slab. The rear remains square and the
// side bevels taper out before the sill so the two surfaces meet exactly.
function slab(parent, name, material, w, d, top, h, r, b, wood = false) {
  const pos = [],
    uv = [],
    faces = [],
    normals = [];
  const a = w / 2,
    z = d / 2;
  const ring = [];
  const mark = (x, y, nx, nz, edge = 1) => ring.push({ x, y, nx, nz, edge });
  mark(-a, -z, 0, -1, 0);
  mark(a, -z, 0, -1, 0);
  mark(a, -z, 1, 0, 0);
  mark(a, -z + 102, 1, 0, 0);
  mark(a, -z + 156, 1, 0, 0.5);
  mark(a, -z + 216, 1, 0);
  for (const sign of [1, -1]) {
    for (let j = 0; j <= 24; j++) {
      const angle = ((j + (sign < 0 ? 24 : 0)) * Math.PI) / 48;
      const c = Math.cos(angle),
        s = Math.sin(angle);
      mark(sign * (a - r) + r * c, z - r + r * s, c, s);
    }
  }
  mark(-a, -z + 216, -1, 0);
  mark(-a, -z + 156, -1, 0, 0.5);
  mark(-a, -z + 102, -1, 0, 0);
  mark(-a, -z, -1, 0, 0);
  const per = ring.length;
  const profile = [];
  for (let i = 0; i <= 8; i++) profile.push([(i * Math.PI) / 16, 1]);
  for (let i = 8; i >= 0; i--) profile.push([(i * Math.PI) / 16, -1]);
  function add(x, y, z, nx, ny, nz) {
    pos.push(x, y, z);
    normals.push(nx, ny, nz);
    if (wood) uv.push((x + 0.64 * z) / 745, (y + 0.3 * z) / 238);
    else
      uv.push(0.5 + (x + (y * x) / a) / w, 0.5 + (-z - (y * z) / (d / 2)) / w);
  }
  for (let row = 0; row < profile.length; row++) {
    const [theta, sign] = profile[row];
    const c = Math.cos(theta),
      s = Math.sin(theta);
    for (const [j, { x, y, nx, nz, edge }] of ring.entries()) {
      const inset = b * (1 - s) * edge;
      const k = sign > 0 ? edge : 1;
      const level = sign > 0 ? -b * (1 - c) : -h + b * (1 - c);
      const normAngle = ((1 - k) * Math.PI) / 2 + k * theta;
      add(
        x - inset * nx,
        level,
        y - inset * nz,
        nx * Math.sin(normAngle),
        sign * Math.cos(normAngle),
        nz * Math.sin(normAngle),
      );
      if (row > 0 && j < per - 1) {
        const start = (row - 1) * per + j,
          next = start + per;
        faces.push(start, start + 1, next, start + 1, next + 1, next);
      }
    }
  }
  // Duplicate the perimeter along the flat caps to retain a crisp rear edge.
  for (const sign of [1, -1]) {
    const y = sign > 0 ? 0 : -h,
      center = pos.length / 3;
    add(0, y, 0, 0, sign, 0);
    for (const [j, { x, y: z, nx, nz, edge }] of ring.entries()) {
      add(x - b * edge * nx, y, z - b * edge * nz, 0, sign, 0);
      if (j < per - 1) {
        const k = center + 1 + j;
        if (sign > 0) faces.push(center, k + 1, k);
        else faces.push(center, k, k + 1);
      }
    }
  }
  const geo = new T.BufferGeometry();
  for (const [key, data, size] of [
    ["position", pos, 3],
    ["normal", normals, 3],
    ["uv", uv, 2],
  ])
    geo.setAttribute(key, new T.Float32BufferAttribute(data, size));
  geo.setIndex(faces);
  return mesh(parent, name, geo, material, 0, top, 0);
}

export function createMarbleBase({
  width = 2.06,
  depth = 1.3,
  backing = true,
  size = 1024,
  seed = 1281,
} = {}) {
  const root = group("Marble base");
  const w = width * 650,
    d = depth * 650;
  slab(root, "Stone", createMarbleMaterial({ size, seed }), w, d, 0, 53, 64, 9);
  if (backing) {
    const oak = new T.MeshStandardNodeMaterial({
      name: "Beech",
      map: timber(),
      color: 0xe69750,
      roughness: 0.59,
    });
    slab(root, "Wood backing", oak, w - 10, d - 10, -53, 31, 61, 6, true);
  }
  root.scale.setScalar(1 / 650);
  return root;
}
