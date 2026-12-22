import * as T from "three/webgpu";
import { mesh, group } from "./geometry.js";
import { random, noise, tex, timber } from "./materials.js";
import { createMarbleBase } from "./marble.js";

const unit = 650;
export const defaults = {
  width: 2.06,
  depth: 1.3,
  height: 1.32,
  frameDepth: 100 / unit,
  railWidth: 74 / unit,
  backing: true,
  seed: 1281,
  size: 1024,
};

// Seeded color and bump for a luminous, diffusing pane. The distant sky
// fades toward warm sunlight on the left and cool powder blue on the right.
function frost(width, height, seed) {
  const rand = random(seed + 71),
    n = noise(256, rand);
  const w = 1536,
    h = Math.round((w * height) / width);
  const rgba = new Uint8ClampedArray(w * h * 4);
  const gauss = (x) => Math.exp(-x * x);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const u = i / w,
        v = j / h,
        x = u * width,
        y = v * height;
      const cloud =
        n(u * 5, v * 3) + 0.46 * n(u * 12, v * 7) + 0.27 * n(u * 31, v * 20);
      const blur = n(u * 73, v * 42) + 0.72 * n(u * 120, v * 70);
      const ice = n(x * 0.42, y * 0.42) + 0.6 * n(x * 0.85, y * 0.85);
      const sun = gauss((u - 0.065) / 0.33) * gauss((v - 0.855) / 0.63);
      const warmth = Math.min(1, 1.1 * sun + 0.14 * (1 - u) + 0.1 * cloud);
      const haze = gauss((v - 0.14 + cloud * 0.038) / 0.13);
      const grain =
        (rand() + rand() - 1) * 18 + ice * 19 + blur * 4 + cloud * 10;
      const fleck = rand() < 0.014 ? 36 * rand() : 0;
      const dist = Math.min(x, width - x, y, height - y);
      const penumbra = 28 * Math.exp(-dist / 6) + 10 * Math.exp(-dist / 24);
      const rim = 15 * Math.exp(-dist / 18);
      const q = grain + fleck - penumbra + rim + 4 * sun;
      const r = 167 + 26 * v + 22 * haze + warmth * 83;
      const g = 218 + 12 * v + 8 * haze + warmth * 19;
      const b = 230 + 8 * v + 6 * haze - warmth * 34;
      rgba.set([r + q, g + q, b + q, 255], (j * w + i) * 4);
    }
  const map = tex(new Uint8Array(rgba.buffer), w, h);
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping;
  return map;
}

function pane(parent, w, h, z, seed) {
  const film = frost(w, h, seed);
  const mat = new T.MeshStandardNodeMaterial({
    name: "Frosted daylight",
    map: film,
    color: 0x313336,
    emissiveMap: film,
    emissive: 0xffffff,
    emissiveIntensity: 0.96,
    bumpMap: film,
    bumpScale: 0.44,
    roughness: 0.74,
    metalness: 0,
  });
  // The physical thickness is visible when examining the frame edge-on.
  // The night sky and the snow are painted on the room side only (see
  // lighting.js), so the outer (-Z) face is a separate, flat surface.
  const box = new T.BoxGeometry(w, h, 9);
  box.setIndex(Array.from(box.index.array.slice(0, 30)));
  box.clearGroups();
  const glass = mesh(parent, "Frosted glass", box, mat, 0, 0, z);
  // The average colour of that sky, without the snow.
  const outside = mesh(
    glass,
    "Outer pane",
    new T.PlaneGeometry(w, h),
    new T.MeshBasicNodeMaterial({ color: 0x476581 }),
    0,
    0,
    -4.5,
  );
  outside.rotation.y = Math.PI;
  for (const o of [glass, outside]) o.castShadow = o.receiveShadow = false;
  return glass;
}

// Cross-section of a milled, mitred rail in (distance inward, depth).
// The wide face rolls over to a small, inset stop against the glass.
function profile(t, d) {
  const z = d / 2,
    scale = t / 74;
  const pts = [];
  const add = (a, b, shade) => pts.push([a, b, shade]);
  function arc(cx, cy, r, start, end, shade0, shade1, segments = 6) {
    for (let j = 1; j <= segments; j++) {
      const a = start + ((end - start) * j) / segments;
      add(
        cx + r * Math.cos(a),
        cy + r * Math.sin(a),
        shade0 + ((shade1 - shade0) * j) / segments,
      );
    }
  }
  const bevel = 7 * scale;
  const ht = Math.PI / 2;
  add(0, -z + bevel, 0.91);
  add(0, z - bevel, 1);
  arc(bevel, z - bevel, bevel, Math.PI, ht, 1, 1);
  add(t - bevel, z, 1);
  arc(t - bevel, z - bevel, bevel, ht, 0, 1, 0.95);
  add(t, z * 0.51, 0.75);
  add(t + 0.65, z * 0.48, 0.6);
  add(t + 2, z * 0.48, 0.92);
  add(t + 11 * scale, z * 0.48, 1);
  arc(t + 11 * scale, z * 0.48 - 3, 3, ht, 0, 1, 0.9, 4);
  add(t + 11 * scale + 3, 4.4, 0.64);
  add(t + 11 * scale + 3, -4.4, 0.64);
  add(t + 11 * scale + 3, -z * 0.48 + 3, 0.92);
  arc(t + 11 * scale, -z * 0.48 + 3, 3, 0, -ht, 0.92, 1, 4);
  add(t + 2, -z * 0.48, 0.92);
  add(t + 0.65, -z * 0.48, 0.6);
  add(t, -z * 0.51, 0.72);
  add(t, -z + bevel, 0.95);
  arc(t - bevel, -z + bevel, bevel, 0, -ht, 0.95, 1);
  add(bevel, -z, 1);
  arc(bevel, -z + bevel, bevel, -ht, -Math.PI, 1, 0.91);
  return pts;
}

function makeRail(parent, name, index, w, h, d, t, material) {
  const p = profile(t, d);
  const pos = [],
    uv = [],
    col = [],
    indices = [];
  const upright = index % 2 === 1,
    length = upright ? h : w;
  // All four boards share identical shoulder lines at the mitres.
  // On each board the local positive X axis follows the grain.
  const samples = [
    0,
    1.05,
    3,
    12,
    35,
    80,
    length / 2,
    -80,
    -35,
    -12,
    -3,
    -1.05,
    0,
  ];
  const cols = samples.length;
  let distance = 0;
  for (let j = 0; j < p.length; j++) {
    const [a, z, tint] = p[j];
    if (j) distance += Math.hypot(a - p[j - 1][0], z - p[j - 1][1]);
    for (let k = 0; k < cols; k++) {
      const q = samples[k];
      const edge = k === 0 || k === cols - 1;
      const x = k === 6 ? 0 : k < 6 ? -length / 2 + a + q : length / 2 - a + q;
      const y = a - (upright ? w : h) / 2;
      let depth = z;
      if (edge) depth -= Math.sign(z) * 0.66;
      if (index === 0) pos.push(x, y, depth);
      if (index === 1) pos.push(-y, x, depth);
      if (index === 2) pos.push(-x, -y, depth);
      if (index === 3) pos.push(y, -x, depth);
      uv.push(
        0.5 + (index % 2 ? -0.1 : 0.0) + x / 1450,
        distance / 505 + 0.046 * index,
      );
      const seam = Math.abs(Math.abs(x) - (length / 2 - a));
      let shade =
        tint * (edge ? 0.58 : 0.99) * (1 - 0.12 * Math.exp(-seam / 12));
      if (index === 0) shade *= 1 - 0.24 * Math.exp(-a / 19);
      // Shade deep corners and the narrow grooves next to the glass.
      const warm = index === 2 || index === 3 ? 0.97 : 1;
      if (a > t - 1 && z > 0) shade *= 1 - 0.21 * Math.exp(-seam / 53);
      if (a > t - 2 && z > 0 && z < d * 0.36 && index === 2) shade *= 0.84;
      if (index === 3 && a > t - 3 && z > 0) shade *= 0.87;
      if (index === 1 && a < 1) shade *= 0.86;
      col.push(shade, shade * warm, shade * warm * warm);
      if (j > 0 && k > 0) {
        const n = j * cols + k;
        indices.push(n - cols - 1, n - cols, n, n - cols - 1, n, n - 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  for (const [key, data, s] of [
    ["position", pos, 3],
    ["color", col, 3],
    ["uv", uv, 2],
  ])
    g.setAttribute(key, new T.Float32BufferAttribute(data, s));
  g.setIndex(indices);
  g.computeVertexNormals();
  return mesh(parent, name, g, material);
}

export function createWindow(options = {}) {
  const { width, height, frameDepth, railWidth, seed } = {
    ...defaults,
    ...options,
  };
  const w = width * unit,
    h = height * unit,
    d = frameDepth * unit,
    t = railWidth * unit;
  if (Math.min(w, h) < 2 * (t + 100) || d < 45 || t < 32)
    throw new RangeError(
      "Window dimensions are too small for the rail profile",
    );
  const frame = group("Window");
  const joinery = group("Frame", frame, 0, h / 2, 0);
  const wood = timber();
  const finish = new T.MeshStandardNodeMaterial({
    name: "Honey beech",
    color: 0xffcf9a,
    roughness: 0.46,
    map: wood,
    bumpMap: wood,
    bumpScale: 0.22,
    vertexColors: true,
  });
  for (const [i, name] of [
    "Wooden sill",
    "Right jamb",
    "Head rail",
    "Left jamb",
  ].entries())
    makeRail(joinery, name, i, w, h, d, t, finish);
  pane(joinery, w - 2 * t - 15, h - 2 * t - 15, 0, seed);
  frame.scale.setScalar(1 / unit);
  return frame;
}

export function createBackground(options = {}) {
  const spec = { ...defaults, ...options };
  const { width, depth, frameDepth } = spec;
  if (depth < frameDepth + 0.42)
    throw new RangeError("Increase the floor depth");
  const root = group("Winter window");
  const floor = createMarbleBase(spec),
    window = createWindow(spec);
  window.position.z = (-depth + frameDepth) / 2;
  root.add(floor, window);
  return { root, window, floor, spec };
}
