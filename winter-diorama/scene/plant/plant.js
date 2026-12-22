import { fitLoop, makeTie } from "./tie.js";
import * as T from "three/webgpu";
import { group, mesh } from "./geometry.js";
import { createPot } from "./pot.js";
import { foliageMaterial, blade, shadeCanopy } from "./leaf.js";
import { random } from "./materials.js";
import { createAngel } from "./angel.js";

// Branch control points use the crop as a tracing grid. X and Y are the
// front projection. The third coordinate is depth toward the viewer.
// Convert once to Y-up coordinates. The geometry then works at any angle.
const V = T.Vector3;
const s = 0.35,
  c = Math.sqrt(1 - s * s);
export const referenceElevation = Math.asin(s);
function xyz([x, y, z]) {
  return new V(x - 355, (858 - y + s * z) / c, z);
}
function branch(parent, material, path, r0, r1, label) {
  const curve = new T.CatmullRomCurve3(path.map(xyz));
  const g = new T.TubeGeometry(curve, (path.length - 1) * 9, 1, 14, false);
  const { position: p, normal: n } = g.attributes,
    colors = [];
  const v = new V();
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / 15) / ((path.length - 1) * 9);
    const r = r0 + (r1 - r0) * t;
    v.fromBufferAttribute(n, i).multiplyScalar(r - 1);
    p.setXYZ(i, p.getX(i) + v.x, p.getY(i) + v.y, p.getZ(i) + v.z);
    colors.push(0.118 + 0.091 * t, 0.24 + 0.084 * t, 0.013 + 0.012 * t);
  }
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  // Close both ends so the stalk remains solid at every angle.
  const indices = Array.from(g.index.array);
  for (let i = 0; i < 14; i++) {
    const k = p.count - 15;
    indices.push(0, i + 1, i, k, k + i, k + i + 1);
  }
  g.setIndex(indices);
  g.computeVertexNormals();
  return mesh(parent, label, g, material);
}

export function createPlant({
  scale = 1 / 795,
  seed = 179,
  quality = "fine",
  withAngel = false,
  cordLength = 174,
} = {}) {
  const root = group("Potted succulent"),
    pot = createPot(seed);
  root.add(pot);
  root.scale.setScalar(scale);
  const plant = group("Foliage", root),
    stalks = group("Stems", plant),
    leaves = group("Leaves", plant);
  const leafMat = foliageMaterial(seed + 1);
  const stemMat = new T.MeshStandardNodeMaterial({
    name: "Living stems",
    vertexColors: true,
    roughness: 0.56,
  });
  const rand = random(seed);
  const stems = [],
    blades = [];
  function stem(points, r0, r1, name = "Shoot") {
    stems.push(branch(stalks, stemMat, points, r0, r1, name));
    const end = xyz(points.at(-1)),
      node = new T.SphereGeometry(r1 * 1.04, 12, 10);
    node.translate(...end.toArray());
    const tint = [];
    for (let j = 0; j < node.attributes.position.count; j++)
      tint.push(0.185, 0.332, 0.018);
    node.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
    stems.push(mesh(stalks, "Leaf joint", node, stemMat));
  }
  // From each node a short petiole leads to a thick scalloped leaf.
  function leaf(
    node,
    base,
    tip,
    width,
    bank,
    arch,
    light = 1,
    twist = 0.26,
    name = "Leaf",
  ) {
    const mid = node.map((a, i) => 0.5 * (base[i] + a));
    mid[1] += (base[1] - node[1]) * -0.08;
    mid[0] += (node[0] - base[0]) * 0.13;
    stem(
      [node, mid, base],
      Math.min(8, width * 0.13),
      Math.min(5, width * 0.097),
      "Petiole",
    );
    const b = blade(leaves, leafMat, {
      start: xyz(base).lerp(xyz(node), 0.045),
      end: xyz(tip),
      halfWidth: width,
      bank: (bank * Math.PI) / 180,
      arch,
      twist,
      seed: Math.floor(rand() * 1e6),
      sideways: (rand() - 0.5) * 8,
      light,
      name,
      quality,
    });
    blades.push(b);
    return b;
  }
  const M = [
    [397, 566, -50],
    [409, 462, -49],
    [413, 362, -36],
    [406, 282, -23],
    [394, 211, -13],
    [386, 168, -9],
    [366, 122, -2],
  ];
  stem(M, 15, 6.1, "Tall stem");
  leaf(
    M[6],
    [365, 119, 0],
    [296, 11, -27],
    62,
    16,
    5,
    1.18,
    -0.38,
    "Crown leaf",
  );
  leaf(M[5], [395, 161, 0], [518, 83, 60], 54, -21, 8, 1.22, 0.39);

  leaf(M[3], [357, 234, -22], [168, 183, 4], 72, 42, 27, 0.96, -0.13);
  const hanger = leaf(
    M[3],
    [446, 263, 21],
    [653, 217, 254],
    63,
    -86,
    54,
    1.11,
    0.04,
    "Hanging leaf",
  );

  // Leave the right-hand margin open beneath the pendant.
  leaf(M[2], [438, 343, -33], [514, 306, -51], 44, -40, 10, 1.1, 0.13);
  leaf(M[2], [379, 341, 8], [263, 309, 84], 58, 64, 18, 1.02, -0.25);
  leaf(M[1], [437, 441, -39], [512, 398, -8], 46, -40, 11, 0.91, 0.05);

  // The shorter shoot sweeps out to the left of the central stem.
  const L = [
    [319, 576, -51],
    [288, 497, -38],
    [238, 411, -28],
    [203, 351, -24],
    [184, 337, -22],
  ];
  stem(L, 12.4, 5.9, "Left shoot");
  leaf(L[4], [180, 331, -20], [76, 282, 29], 56, 37, 10, 1.15, 0.2);
  leaf(L[3], [209, 332, -51], [221, 258, -72], 30, -22, 4, 0.9, 0.09);
  leaf(L[2], [210, 408, 1], [55, 435, 58], 66, 58, 27, 0.98, -0.25);
  leaf(L[1], [261, 489, -62], [151, 489, -142], 41, 55, 19, 0.78, -0.34);

  // A low fan at the rim, with a single large leaf hanging over the lip.
  const F = [
    [353, 597, 59],
    [345, 541, 72],
    [323, 467, 90],
    [306, 414, 105],
  ];
  stem(F, 11, 5.5, "Front shoot");
  leaf(
    F[1],
    [271, 531, 125],
    [46, 588, 249],
    97,
    52,
    29,
    0.91,
    -0.32,
    "Overhanging leaf",
  );
  leaf(F[3], [298, 407, 117], [236, 365, 136], 40, 46, 9, 0.95, 0.26);
  leaf(F[2], [337, 446, 114], [381, 386, 138], 45, -35, 9, 1.02, -0.23);
  leaf(F[1], [330, 520, 122], [364, 630, 249], 61, -8, 24, 1.02, -0.18);
  leaf(F[1], [372, 519, 92], [485, 510, 106], 52, -29, 18, 0.84, 0.24);
  leaf(M[0], [430, 534, -77], [532, 494, -168], 59, -54, 19, 0.78, 0.22);
  leaf(M[0], [374, 524, -87], [292, 434, -168], 59, 42, 18, 0.77, -0.23);
  shadeCanopy(blades, stems);
  const tieFit = fitLoop(hanger);
  const hook = group("Hanging point", root);
  hook.position.copy(tieFit.knot);
  const result = { root, pot, plant, leaves, stalks, hook, tieFit };
  if (withAngel) attachAngel(result, cordLength);
  return result;
}

export function attachAngel(model, stringLength = 174) {
  if (model.angel) return model.angel;
  const angel = createAngel({
    height: (522 * (229 + stringLength)) / 403,
    stringLength,
  });
  angel.rotation.y = -0.12;
  const anchor = angel.getObjectByName("Suspension point");
  angel.position
    .copy(model.hook.position)
    .addScaledVector(anchor.position, -angel.scale.y);
  model.tie = makeTie(angel, model.tieFit);
  model.root.add(angel);
  model.angel = angel;
  return angel;
}
