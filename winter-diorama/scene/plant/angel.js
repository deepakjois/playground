import * as T from "three/webgpu";
import { group, mesh, relief, cylinder } from "./geometry.js";
import { random, tex, timber } from "./materials.js";
const TAU = Math.PI * 2;

function paper() {
  const n = 256,
    rand = random(137);
  const fibers = new Uint8ClampedArray(n * n * 4);
  for (let i = 0; i < fibers.length; i += 4) {
    let shade = 241 + (rand() + rand() - 1) * 17 - (rand() < 0.015 ? 31 : 0);
    fibers.set([shade, shade, shade, 255], i);
  }
  return tex(new Uint8Array(fibers.buffer), n, n);
}
// A double-sided, pleated paper cone with a rolled edge at the hem.
// The points around each ring alternate between the ridge and the valley.
function skirt(parent, material, count) {
  const pos = [],
    uv = [],
    colors = [],
    index = [];
  const steps = count * 2;
  const ring = [
    [0, 0],
    [0.15, 0],
    [0.68, 0],
    [0.973, 0],
    [0.998, -0.16],
    [1, -0.68],
    [0.999, -1.7],
    [0.994, -2.2],
    [0.86, -2.2],
    [0.35, -1.5],
    [0.0, -0.8],
    [0.0, 0],
  ];
  function vertex(i, j, side) {
    const [t, inset] = ring[j];
    const peak = i % 2 === 0;
    const a = (TAU * i) / steps + 0.026 * Math.sin(t * 2.7) + 0.09;
    const w = peak ? 1 : 0.74;
    const r = (8.5 + 61 * t ** 1.08 + 1.6 * Math.sin(a * 4) * t) * w + inset;
    const y =
      167 * (1 - t) + (peak ? 0 : 1.55 * t) + 1.55 * t * Math.sin(3 * a + 0.54);
    pos.push(r * Math.sin(a), y, r * Math.cos(a));
    uv.push(i / 10, t * 2.7);
    const v =
      (peak ? 1 : 0.6) *
      (side ? 1 : 0.86) *
      (inset < -1.6 ? 0.7 : 1) *
      (0.87 + 0.13 * t);
    colors.push(v, v * (peak ? 1 : 0.87), v * (peak ? 1 : 0.68));
  }
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < ring.length; j++) {
      vertex(i, j, i % 2);
      vertex(i + 1, j, i % 2);
    }
    const offset = i * ring.length * 2;
    for (let j = 0; j < ring.length - 1; j++) {
      const n = offset + 2 * j;
      index.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
    }
  }
  const geo = new T.BufferGeometry();
  for (const [name, data, size] of [
    ["position", pos, 3],
    ["uv", uv, 2],
    ["color", colors, 3],
  ])
    geo.setAttribute(name, new T.Float32BufferAttribute(data, size));
  geo.setIndex(index);
  geo.computeVertexNormals();
  mesh(parent, "Pleated paper dress", geo, material);
}
export function createAngel({
  height = 0.65,
  folds = 20,
  stringLength = 174,
} = {}) {
  const root = group("Hanging angel");
  if (
    !Number.isInteger(folds) ||
    folds < 4 ||
    !(height > 0) ||
    !(stringLength > 0)
  )
    throw new RangeError(
      "Use at least four folds and positive height and stringLength",
    );
  const grain = paper(),
    wood = timber();
  const dress = new T.MeshStandardNodeMaterial({
    name: "Ivory paper",
    color: 0xffeac7,
    map: grain,
    bumpMap: grain,
    bumpScale: 0.21,
    roughness: 0.92,
    vertexColors: true,
    side: T.DoubleSide,
  });
  const wing = new T.MeshStandardNodeMaterial({
    name: "Apricot card",
    color: 0xf9b978,
    map: grain,
    bumpMap: grain,
    bumpScale: 0.24,
    roughness: 0.86,
  });
  const bead = new T.MeshStandardNodeMaterial({
    name: "Gilded bead",
    color: 0xffae45,
    map: wood,
    bumpMap: wood,
    bumpScale: 0.33,
    metalness: 0.27,
    roughness: 0.35,
  });
  const thread = new T.MeshStandardNodeMaterial({
    name: "Gold cord",
    color: 0xffca65,
    metalness: 0.45,
    roughness: 0.4,
  });
  skirt(root, dress, folds);
  const silhouette = [
    [0, 144],
    [24, 158, 54, 180, 76, 182],
    [98, 185, 101, 168, 91, 154],
    [100, 143, 93, 131, 84, 128],
    [93, 111, 76, 101, 58, 103],
    [36, 104, 19, 114, 0, 120],
  ];
  for (const sign of [-1, 1]) {
    const path = silhouette.map((row) =>
      row.map((v, i) => (i % 2 ? v : v * sign)),
    );
    const obj = relief(
      root,
      sign < 0 ? "Left wing" : "Right wing",
      wing,
      0,
      0,
      -13,
      path,
      4.6,
      1.05,
    );
    obj.rotation.y = sign * 0.095;
    const { position: p, uv } = obj.geometry.attributes;
    for (let i = 0; i < p.count; i++)
      uv.setXY(i, p.getX(i) / 72, p.getY(i) / 72);
  }
  mesh(root, "Head", new T.SphereGeometry(24.8, 56, 40), bead, 0, 188.5, 0);
  cylinder(root, "Neck", thread, 0, 166, 0, 8.7, 4.1);
  mesh(root, "Knot", new T.SphereGeometry(7.7, 32, 24), bead, 0, 220, 0);
  cylinder(root, "Eyelet", thread, 0, 227, 0, 3.8, 4);
  const top = 229 + stringLength;
  const path = new T.CatmullRomCurve3([
    new T.Vector3(0, 227, 0),
    new T.Vector3(0, 229 + stringLength * 0.28, 0),
    new T.Vector3(0, 229 + 0.76 * stringLength, 0),
    new T.Vector3(0, top, 0),
  ]);
  for (const sign of [-1, 1]) {
    const points = [];
    for (let k = 0; k <= 400; k++) {
      const t = k / 400,
        theta = t * TAU * 39;
      const point = path.getPoint(t);
      point.x += sign * 0.46 * Math.cos(theta);
      point.z += sign * 0.46 * Math.sin(theta);
      points.push(point);
    }
    mesh(
      root,
      "Twisted hanger",
      new T.TubeGeometry(new T.CatmullRomCurve3(points), 400, 0.76, 8, false),
      thread,
    );
  }
  group("Suspension point", root, 0, top, 0);
  root.scale.setScalar(height / top);
  return root;
}
