import * as T from "three/webgpu";
import { random, createMaterials } from "./materials.js";
const TAU = Math.PI * 2;

// Sweep a ridged yarn section along each closed strand. A periodic moving
// frame and integral twist count let the stitches meet at the seam.
function braid(parent, name, loops, point, thickness, material, rand, quality) {
  const sides = quality === "fine" ? 18 : 12;
  const steps = loops * (quality === "fine" ? 20 : 12);
  const turns = loops;
  const positions = [],
    colors = [],
    uv = [],
    indices = [];
  const p = new T.Vector3(),
    tangent = new T.Vector3(),
    side = new T.Vector3(),
    normal = new T.Vector3();
  const up = new T.Vector3(0, 1, 0);
  const shade = Array.from({ length: loops }, () => 0.89 + 0.21 * rand());
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      a = TAU * t;
    p.copy(point(a));
    tangent.subVectors(point(a + 0.0001), point(a - 0.0001)).normalize();
    side.crossVectors(tangent, up).normalize();
    normal.crossVectors(side, tangent).normalize();
    const k = t * loops,
      j = Math.floor(k);
    const lit =
      shade[j % loops] + (shade[(j + 1) % loops] - shade[j % loops]) * (k - j);
    const radius =
      thickness * (1 + 0.046 * Math.sin(13 * a) + 0.019 * Math.sin(23 * a + 2));
    for (let b = 0; b <= sides; b++) {
      const v = b / sides,
        angle = TAU * v;
      const groove = 0.5 + 0.5 * Math.cos(3 * (angle - a * turns));
      const r = radius * (1 - 0.17 * groove ** 2);
      const x = Math.cos(angle) * r,
        y = Math.sin(angle) * r;
      positions.push(
        p.x + x * side.x + y * normal.x,
        Math.max(0, p.y + x * side.y + y * normal.y),
        p.z + x * side.z + y * normal.z,
      );
      const light =
        (0.45 + 0.55 * Math.max(0, Math.sin(angle))) *
        lit *
        (1 - 0.44 * groove ** 2);
      colors.push(light, light, light);
      uv.push(k, v);
      if (i < steps && b < sides) {
        const id = i * (sides + 1) + b,
          next = id + sides + 1;
        indices.push(id, next, id + 1, next, next + 1, id + 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  for (const [key, data, n] of [
    ["position", positions, 3],
    ["color", colors, 3],
    ["uv", uv, 2],
  ])
    g.setAttribute(key, new T.Float32BufferAttribute(data, n));
  g.setIndex(indices);
  g.computeVertexNormals();
  const normals = g.attributes.normal;
  function stitch(i, j) {
    const a = new T.Vector3()
      .fromBufferAttribute(normals, i)
      .add(new T.Vector3().fromBufferAttribute(normals, j))
      .normalize();
    normals.setXYZ(i, a.x, a.y, a.z);
    normals.setXYZ(j, a.x, a.y, a.z);
  }
  for (let i = 0; i <= steps; i++)
    stitch(i * (sides + 1), i * (sides + 1) + sides);
  for (let j = 0; j <= sides; j++) stitch(j, steps * (sides + 1) + j);
  const mesh = new T.Mesh(g, material);
  mesh.name = name;
  mesh.receiveShadow = mesh.castShadow = true;
  parent.add(mesh);
}

export const coasterHeight = 35;
export function createCoaster(m = createMaterials(), quality = "fine") {
  const pad = new T.Group();
  pad.name = "Woven coaster";
  const rand = random(917);
  const polar = (r, a, h) => new T.Vector3(r * Math.cos(a), h, r * Math.sin(a));
  const fill = new T.Mesh(new T.CylinderGeometry(303, 303, 18, 128), m.core);
  fill.position.y = 15;
  fill.name = "Backing";
  fill.receiveShadow = true;
  pad.add(fill);
  for (let row = 0; row < 10; row++) {
    const radius = 18 + row * 30.7,
      n = Math.max(5, Math.round((TAU * radius) / 30));
    const phase = TAU * rand();
    for (const sign of [-1, 1]) {
      braid(
        pad,
        "Row " + (row + 1),
        n,
        (a) => {
          const u = n * a + phase;
          const s = Math.sin(u),
            c = Math.cos(u);
          const r =
            radius +
            sign * (7 + 5.9 * c) +
            1.4 * Math.sin(a * 7 + phase) +
            0.8 * Math.sin(a * 13);
          const h = 24.2 + sign * 4.9 * s + 1.2 * Math.sin(7 * a + phase);
          return polar(r, a + (0.035 * s) / n, h);
        },
        8.15,
        row === 9 ? m.rim : m.yarn,
        rand,
        quality,
      );
    }
  }
  // Return loops at the outer edge and the finishing chain along the rim.
  const count = 64;
  for (const sign of [-1, 1]) {
    braid(
      pad,
      "Edge stitch",
      count,
      (a) => {
        const u = count * a;
        return polar(
          308 + 4.7 * sign * Math.sin(u) + 1.1 * Math.cos(12 * a),
          a,
          16.9 + sign * (5.2 + 3.1 * Math.cos(u)),
        );
      },
      8.4,
      m.yarn,
      rand,
      quality,
    );
  }
  for (const sign of [-1, 1]) {
    braid(
      pad,
      "Finishing chain",
      count,
      (a) => {
        const u = count * a + 0.84;
        return polar(
          306 + sign * (4.4 + 3.7 * Math.cos(u)) + 0.9 * Math.cos(12 * a),
          a,
          31.3 + sign * 3.1 * Math.sin(u),
        );
      },
      5.5,
      m.rim,
      rand,
      quality,
    );
  }
  return pad;
}
