import * as T from "three/webgpu";
import {
  Fn,
  uv,
  vec3,
  vec4,
  abs,
  dot,
  max,
  pow,
  normalize,
  output,
  diffuseColor,
  normalView,
  normalWorld,
} from "three/tsl";
import { random, noise, tex } from "./materials.js";
import { mesh } from "./geometry.js";

const PI = Math.PI,
  sin = Math.sin,
  cos = Math.cos;
const V = T.Vector3;
const gaussian = (x) => Math.exp(-x * x);
export function foliageMaterial(seed) {
  const rand = random(seed),
    n = noise(256, rand),
    w = 512,
    h = 768;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const u = (2 * i) / (w - 1) - 1,
        s = Math.abs(u),
        t = j / (h - 1);
      const m =
        n(6 * u, 10 * t) + 0.64 * n(11 * u, 25 * t) + 0.5 * n(29 * u, 42 * t);
      const stipple = 26 * (rand() + rand() - 1) + 13 * n(118 * u, 244 * t);
      const pore = rand() < 0.012 ? rand() * 44 : 0;
      const mid = gaussian(u / (0.017 + 0.017 * (1 - t))) * (1 - t * 0.84);
      const rib =
        t * 7.7 -
        0.41 * s -
        1.1 * s ** 1.5 +
        0.18 * sin(8 * t) +
        (u > 0 ? 0.31 : 0) +
        0.036 * m;
      const small = gaussian(sin(PI * rib) * 6.8) * (1 - s) * sin(PI * t);
      const vein = mid * 63 + small * 25;
      const tone = 221 + m * 13 + stipple - pore;
      data.set(
        [tone + vein, tone + 0.63 * vein, tone - 0.22 * vein, 255],
        (j * w + i) * 4,
      );
    }
  const map = tex(new Uint8Array(data.buffer), w, h);
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping;
  // Physical, for specularIntensity: the blade keeps 56% of the specular.
  const material = new T.MeshPhysicalNodeMaterial({
    name: "Waxy green leaf",
    map,
    vertexColors: true,
    bumpMap: map,
    bumpScale: 0.094,
    roughness: 0.465,
    metalness: 0,
    specularIntensity: 0.56,
  });
  // Warm diffuse transmission through the thin, backlit edge of the blade.
  material.outputNode = Fn(() => {
    const margin = pow(abs(uv().x.mul(2).sub(1)), 9);
    // The cameras are orthographic, so the view direction is +Z.
    const glow = pow(abs(dot(normalView, vec3(0, 0, 1))).oneMinus(), 2.1);
    const transmitted = max(
      dot(normalWorld, normalize(vec3(0.38, -0.88, 0.75))),
      0,
    );
    const light = output.rgb.add(
      diffuseColor.rgb
        .mul(vec3(1.66, 1.14, 0.35))
        .mul(
          transmitted
            .mul(0.56)
            .add(0.06)
            .add(margin.mul(0.69))
            .add(glow.mul(0.81)),
        ),
    );
    return vec4(light, output.a);
  })();
  return material;
}

// The surface is built as a series of rounded transverse sections. Each
// blade has two faces, an arched midrib, a gently cupped margin and a twist.
export function blade(parent, material, options) {
  const {
    start,
    end,
    halfWidth: w,
    bank,
    arch,
    twist,
    seed,
    sideways = 0,
    light = 1,
    quality = "fine",
    name = "Leaf",
  } = options;
  const rand = random(seed),
    phase = rand() * PI * 2;
  const axis = end.clone().sub(start),
    length = axis.length(),
    along = axis.clone().normalize();
  const view = new V(0, 0.35, Math.sqrt(1 - 0.35 * 0.35));
  const lateral = new V().crossVectors(view, along).normalize();
  const up = new V(0, 1, 0);
  const variation = rand();
  const lobes = Math.max(5, Math.min(10, Math.round(length / 45 + 4)));
  const segments = quality === "fine" ? lobes * 16 : lobes * 9,
    ring = quality === "fine" ? 32 : 20;
  const pos = [],
    uv = [],
    index = [],
    colors = [];
  const shade = new T.Color().setRGB(
    0.054 + variation * 0.033,
    0.165 + variation * 0.092,
    0.004 + rand() * 0.006,
  );
  const lime = new T.Color(0.53, 0.64, 0.04);
  const size = Math.max(2.4, Math.min(9, w * 0.12));
  function point(t, u, top) {
    const f = t * PI;
    const bend = 4 * t * (1 - t);
    const roll = bank + twist * (t - 0.5) + 0.07 * sin(f * 1.4 + phase);
    const widthAxis = lateral.clone().applyAxisAngle(along, roll);
    const normal = new V().crossVectors(along, widthAxis);
    const center = start
      .clone()
      .lerp(end, t)
      .addScaledVector(up, bend * arch)
      .addScaledVector(lateral, bend * sideways);
    const span =
      Math.pow(Math.max(0.000001, sin(f)), 0.485) * (0.61 + 0.72 * t);
    const s = Math.abs(u);
    const angle = Math.acos(1 - 2 * t);
    const wave = lobes * angle + phase + 0.3 * sin(7 * f) + (u > 0 ? 0.55 : 0);
    const crest =
      (Math.sqrt(0.044 + Math.sin(wave) ** 2) - 0.72) *
      Math.min(10.9, 0.18 * w) *
      s ** 2.5;
    const undulation = sin(f * 3.4 + phase + u) * 0.039 * w;
    const half = span * (w + undulation) + crest * Math.min(1, span * 1.65);
    const thickness = size * Math.sqrt(span) * top * (1 - 0.18 * t);
    const rib = 0.023 * w * (1 - s) * gaussian(u / 0.11);
    const cupping =
      span *
      (w * (0.23 * s * s - 0.11 * u ** 4) +
        0.065 * w * sin(f * 3 + phase) * s * s +
        rib);
    return center
      .addScaledVector(widthAxis, u * half)
      .addScaledVector(normal, thickness + cupping)
      .addScaledVector(
        along,
        -cos(f) * crest * 0.36 * Math.min(1, span * 1.65),
      );
  }
  for (let i = 0; i <= segments; i++) {
    const t = (1 - cos((PI * i) / segments)) / 2;
    for (let j = 0; j < ring; j++) {
      const a = (j * 2 * PI) / ring,
        u = sin(a),
        top = cos(a);
      const p = point(t, u, top);
      pos.push(p.x, p.y, p.z);
      uv.push(0.5 + 0.5 * u, t);
      const rim = Math.max(Math.abs(u) ** 14, 0.83 * t ** 14);
      const wash = 0.043 * sin(t * 4.6 + phase) * u + 0.067 * t;
      const c = shade
        .clone()
        .lerp(lime, Math.max(0, 0.014 + wash + rim * 0.77));
      c.multiplyScalar(
        light *
          (0.78 + 0.22 * t) *
          (0.93 + 0.07 * top) *
          (0.87 + 0.13 * Math.min(1, t * 5)),
      );
      colors.push(c.r, c.g, c.b);
      if (i < segments) {
        const k = i * ring + j,
          b = i * ring + ((j + 1) % ring);
        index.push(k, k + ring, b, b, k + ring, b + ring);
      }
    }
  }
  const geo = new T.BufferGeometry();
  for (const [key, data, n] of [
    ["position", pos, 3],
    ["uv", uv, 2],
    ["color", colors, 3],
  ])
    geo.setAttribute(key, new T.Float32BufferAttribute(data, n));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const obj = mesh(parent, name, geo, material);
  return { obj, point, segments, ring };
}

// Coarse leaf samples approximate the occlusion of diffuse skylight. This
// is attached to vertex colors, independent of the inspection renderer.
export function shadeCanopy(blades, stems) {
  const samples = [];
  for (const { obj, segments, ring } of blades) {
    const p = obj.geometry.attributes.position;
    const step = Math.round(segments / 8);
    for (let i = step; i < segments - 4; i += step) {
      const left = new V().fromBufferAttribute(p, i * ring + ring / 4);
      const right = new V().fromBufferAttribute(p, i * ring + (3 * ring) / 4);
      const rad = left.distanceTo(right) * 0.24;
      for (const t of [0.22, 0.78]) {
        const { x, y, z } = left.clone().lerp(right, t);
        samples.push({ x, y, z, area: rad * rad, owner: obj });
      }
    }
  }
  const grids = new Map(blades.map((b) => [b.obj, b]));
  for (const o of [...grids.keys(), ...stems]) {
    const { position: p, color } = o.geometry.attributes;
    function shade(i) {
      let occ = 0;
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      for (const s of samples) {
        if (s.owner === o || s.y < y - 16) continue;
        const dx = s.x - x,
          dy = s.y - y,
          dz = s.z - z;
        const dist = dx * dx + dy * dy + dz * dz;
        if (dist < 95000)
          occ += (s.area / (dist + 1.6 * s.area + 92)) * (1 - dist / 95000);
      }
      return 0.175 + 0.825 * Math.exp(-0.32 * occ);
    }
    // Sample one in every few rings and interpolate over the curved surface.
    // The occlusion field changes much more slowly than the scalloped outline.
    const grid = grids.get(o);
    const ao = new Float32Array(p.count);
    if (grid) {
      const { ring, segments } = grid,
        ds = ring === 32 ? 4 : 3,
        da = ring === 32 ? 4 : 2;
      for (let row = 0; row <= segments; row += ds) {
        const start = row * ring;
        for (let j = 0; j < ring; j += da) ao[start + j] = shade(start + j);
        for (let j = 0; j < ring; j += da) {
          const l = ao[start + j],
            r = ao[start + ((j + da) % ring)];
          for (let k = 1; k < da; k++)
            ao[start + j + k] = l + (r - l) * (k / da);
        }
        if (!row) continue;
        for (let j = 0; j < ring; j++) {
          const l = ao[start + j - ds * ring],
            r = ao[start + j];
          for (let k = 1; k < ds; k++)
            ao[start + j - k * ring] = r + (l - r) * (k / ds);
        }
      }
    } else {
      for (let i = 0; i < p.count; i++) ao[i] = shade(i);
    }
    for (let i = 0; i < p.count; i++) {
      const light = ao[i];
      color.setXYZ(
        i,
        color.getX(i) * light,
        color.getY(i) * light,
        color.getZ(i) * light,
      );
    }
  }
}
