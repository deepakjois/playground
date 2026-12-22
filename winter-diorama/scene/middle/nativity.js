import * as T from "three/webgpu";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { createCoaster, coasterHeight } from "./coaster.js";
import { createMaterials } from "./materials.js";
export { createCoaster, createMaterials };

function group(name) {
  const g = new T.Group();
  g.name = name;
  return g;
}
function add(parent, name, g, material, x, y, z, grain = "x") {
  const p = g.attributes.position,
    uv = g.attributes.uv;
  // Use local coordinates so grain follows a board when it is rotated.
  const seed = parent.children.length * 57.17;
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i),
      b = p.getY(i),
      c = p.getZ(i);
    const [u, v] =
      grain === "x"
        ? [a + 0.23 * c, b + 0.72 * c]
        : grain === "y"
          ? [b + 0.18 * c, a + 0.68 * c]
          : [c + 0.25 * a, b + 0.72 * a];
    uv.setXY(i, (u + seed * 3) / 475, (v + seed) / 237.5);
  }
  const mesh = new T.Mesh(g, material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function board(parent, name, m, x, y, z, w, h, d, r = 1.6) {
  return add(
    parent,
    name,
    new RoundedBoxGeometry(w, h, d, 2, r),
    m,
    x,
    y,
    z,
    w >= h ? "x" : "y",
  );
}

function silhouette(
  parent,
  name,
  m,
  x,
  y,
  z,
  path,
  depth,
  bevel = 1.5,
  grain = "x",
) {
  const s = new T.Shape();
  for (const [i, p] of path.entries())
    s[
      i === 0
        ? "moveTo"
        : p.length === 2
          ? "lineTo"
          : p.length === 4
            ? "quadraticCurveTo"
            : "bezierCurveTo"
    ](...p);
  s.closePath();
  const g = new T.ExtrudeGeometry(s, {
    curveSegments: 22,
    depth: depth - 2 * bevel,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
  });
  g.translate(0, 0, -depth / 2 + bevel);
  return add(parent, name, g, m, x, y, z, grain);
}

function bead(parent, m, x, y, r) {
  return add(
    parent,
    "Wooden bead",
    new T.SphereGeometry(r, 40, 28),
    m,
    x,
    y,
    0,
  );
}

export const deckHeight = 151,
  sillHeight = 16;
export function createSled(m = createMaterials()) {
  const sled = group("Sled");
  const runner = [
    [237, 1.8],
    [-165, 1.8],
    [-242, 1.8, -283, 52, -283, 118],
    [-283, 158, -260, 187, -229, 187],
    [-199, 187, -183, 172, -183, 149],
    [-183, 133, -192, 122, -201, 116],
    [-210, 109, -211, 98, -207, 87],
    [-200, 62, -181, 47, -151, 47],
    [237, 47],
  ];
  for (const z of [-75, 75])
    silhouette(sled, "Scroll runner", m.rail, 0, 0, z, runner, 45, 1.8);
  const dowel = new T.CylinderGeometry(11, 11, 114, 40);
  dowel.rotateX(Math.PI / 2);
  add(sled, "Dowel", dowel, m.beech, -227, 141, 0, "z");
  for (const x of [-70, 124])
    board(sled, "Cross bearer", m.beech, x, 86.4, 0, 34, 75.2, 188, 1.6);
  for (let i = 0; i < 5; i++) {
    board(
      sled,
      "Deck plank " + (i + 1),
      i % 2 === 0 ? m.deck : m.beech,
      42,
      137.5,
      (i - 2) * 37.4,
      375,
      27,
      37.4,
      1.15,
    );
  }
  return sled;
}

export function createHouse(m = createMaterials()) {
  const house = group("House");
  board(house, "Sill", m.sill, 0, 8, 0, 235, 16, 46, 1.7);
  for (const side of [-1, 1]) {
    const x = side * 95;
    silhouette(
      house,
      "Upright",
      m.beech,
      x,
      0,
      0,
      [
        [-13, 17.4],
        [13, 17.4],
        [13, 147 - side * 13],
        [-13, 147 + side * 13],
      ],
      36,
      1.4,
      "y",
    );
  }
  // A mitred peak leaves the front and back of the house open.
  for (const side of [-1, 1]) {
    const points = [
      [1.35, 278],
      [133, 145],
      [115, 127],
      [1.35, 242],
    ].map(([x, y]) => [x * side, y]);
    silhouette(house, "Roof beam", m.roof, 0, 0, 0, points, 59, 1.35);
    const beam = house.children.at(-1),
      { position: p, uv, normal } = beam.geometry.attributes;
    const tint = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * side,
        y = p.getY(i),
        z = p.getZ(i);
      const top = Math.max(0, normal.getY(i) * 1.414);
      const gain = side === 1 ? [1.27, 2.1, 2.6] : [3.5, 9.3, 6.7];
      tint.push(...gain.map((k) => 0.91 + k * top));
      uv.setXY(i, (x - y + 370) / 410, (x + y + 0.95 * z + side * 31) / 149);
    }
    beam.geometry.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  }
  board(house, "Peak joint", m.walnut, 0, 230, -5, 22, 22, 26, 1).rotation.z =
    Math.PI / 4;
  return house;
}

export function createMary(m = createMaterials()) {
  const mary = group("Mary");
  silhouette(
    mary,
    "Blue cloak",
    m.blue,
    0,
    0,
    0,
    [
      [-22, 2],
      [22, 2],
      [22, 35],
      [8, 43, 5, 60, 1, 73],
      [-15, 73],
      [-22, 70, -22, 61],
    ],
    30,
    2,
    "y",
  );
  bead(mary, m.skin, -7, 87, 16);
  return mary;
}

export function createJoseph(m = createMaterials()) {
  const joseph = group("Joseph");
  silhouette(
    joseph,
    "Green cloak",
    m.green,
    0,
    0,
    0,
    [
      [-19, 2],
      [19, 2],
      [19, 85],
      [18, 88, 14, 88],
      [4, 88],
      [-19, 74],
    ],
    31,
    2,
    "y",
  );
  bead(joseph, m.skin, 7, 101, 16);
  return joseph;
}

export function createBaby(m = createMaterials()) {
  const baby = group("Baby in manger");
  silhouette(
    baby,
    "Foot",
    m.manger,
    0,
    0,
    0,
    [
      [-11, 1.6],
      [11, 1.6],
      [8, 21],
      [-8, 21],
    ],
    20,
    1.6,
    "y",
  );
  silhouette(
    baby,
    "Manger",
    m.manger,
    0,
    0,
    0,
    [
      [-13, 23],
      [13, 23],
      [17, 39],
      [-17, 39],
    ],
    25,
    1.7,
  );
  bead(baby, m.skin, 0, 48, 11.6);
  const baseY = new T.Box3().setFromObject(baby, true).min.y;
  for (const c of baby.children) c.position.y -= baseY;
  return baby;
}

export function createDonkey(m = createMaterials()) {
  const donkey = group("Donkey");
  silhouette(
    donkey,
    "Carved donkey",
    m.donkey,
    0,
    0,
    0,
    [
      [58, 2],
      [36, 2],
      [36, 20],
      [34, 22, 32, 22],
      [6, 22],
      [3, 22, 3, 18],
      [3, 5],
      [3, 2, -1, 2],
      [-17, 2],
      [-20, 2, -20, 5],
      [-20, 29],
      [-21, 41, -29, 42, -36, 40],
      [-42, 38, -46, 36, -51, 38],
      [-58, 42, -59, 48, -55, 55],
      [-47, 73],
      [-51, 84, -50, 95],
      [-50, 101, -45, 100],
      [-39, 99, -18, 80, -13, 76],
      [39, 76],
      [54, 76, 58, 68, 58, 55],
    ],
    26,
    2,
  );
  return donkey;
}

// Local modeling units follow the reference image. Y is up, +Z is front.
// Parts have independent transforms and their own floor-level pivots.
export const placement = {
  coaster: [0, 0, 0],
  sled: [0, coasterHeight, 0],
  house: [20, coasterHeight + deckHeight, -29],
  mary: [-34, coasterHeight + deckHeight + sillHeight, -28],
  baby: [17, coasterHeight + deckHeight + sillHeight, -28],
  joseph: [68, coasterHeight + deckHeight + sillHeight, -28],
  donkey: [159, coasterHeight + deckHeight, 44],
};

export function createNativity({ scale = 1 / 650, quality = "fine" } = {}) {
  const m = createMaterials();
  const parts = {
    coaster: createCoaster(m, quality),
    sled: createSled(m),
    house: createHouse(m),
    mary: createMary(m),
    baby: createBaby(m),
    joseph: createJoseph(m),
    donkey: createDonkey(m),
  };
  const root = group("Nativity sled");
  for (const [id, part] of Object.entries(parts)) {
    part.position.fromArray(placement[id]);
    root.add(part);
  }
  root.scale.setScalar(scale);
  return { root, parts };
}
export function disposeNativity(root) {
  const resources = new Set();
  root.traverse((o) => {
    if (o.isMesh) {
      resources.add(o.geometry);
      resources.add(o.material);
      if (o.material.map) resources.add(o.material.map);
      if (o.material.bumpMap) resources.add(o.material.bumpMap);
    }
  });
  for (const r of resources) r.dispose();
  root.removeFromParent();
}
