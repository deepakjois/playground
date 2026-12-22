import * as T from "three/webgpu";
import { group, block, cylinder, relief } from "./geometry.js";

function palette() {
  const colors = {
    red: 0xec030e,
    scarlet: 0xf71015,
    ruby: 0xca0013,
    white: 0xfff5df,
    snow: 0xfff8ec,
    skin: 0xf5b476,
    black: 0x221f1f,
    eye: 0x221915,
    glint: 0xfff5e5,
    green: 0x24922b,
    blue: 0x0fbad0,
    yellow: 0xffd322,
    amber: 0xffad0c,
    clay: 0xc46629,
    brick: 0xd67430,
    copper: 0xc75b22,
    mortar: 0x713115,
  };
  return Object.fromEntries(
    Object.entries(colors).map(([name, color]) => [
      name,
      new T.MeshStandardNodeMaterial({
        name,
        color,
        roughness: ["clay", "mortar", "brick", "copper"].includes(name)
          ? 0.46
          : 0.225,
        metalness: 0,
      }),
    ]),
  );
}
function snowBase(parent, m) {
  const assembly = group("Chimney", parent);
  for (const [x, w] of [
    [-90, 90],
    [45, 180],
  ])
    block(assembly, "Snow base", m.snow, x, 26, 0, w - 0.65, 52, 194, 2);
  for (const sign of [-1, 1]) {
    const x = sign * 114;
    block(assembly, "Snow ledge", m.white, x, 60, 0, 41, 16, 191, 1.8);
    for (let j = 0; j < 4; j++) {
      const z = -67 + 43 * j;
      const h = [15, 23, 22, 18][j];
      block(assembly, "Snow block", m.snow, x, 68 + h / 2, z, 39, h, 42.7, 2);
      cylinder(assembly, "Snow stud", m.snow, x, 68 + h + 4, z, 12, 8);
    }
  }
  const w = 188,
    d = 168;
  block(assembly, "Recessed joints", m.mortar, 0, 102, 0, w - 7, 100, d - 7, 2);
  const rows = [
    [72, 91, 25],
    [25, 92, 71],
    [48, 91, 49],
    [47, 50, 91],
  ];
  for (let i = 0; i < 4; i++) {
    const height = 64.5 + i * 25;
    for (const side of [-1, 1]) {
      let start = -w / 2;
      for (const [j, l] of rows[i].entries()) {
        block(
          assembly,
          "Brick",
          [m.brick, m.clay, m.copper][(i + j) % 3],
          start + l / 2,
          height,
          side * (d / 2 - 13),
          l - 1.1,
          24.3,
          26,
          2,
        );
        start += l;
      }
      const cut = i % 2 ? 34 : 75;
      for (const [z, len] of [
        [-58 + cut / 2, cut],
        [cut / 2, 116 - cut],
      ]) {
        block(
          assembly,
          "Return brick",
          i % 2 ? m.clay : m.brick,
          side * (w / 2 - 12),
          height,
          z,
          24,
          24.3,
          len - 1,
          2,
        );
      }
    }
  }
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 4; col++) {
      const x = (col - 1.5) * 47,
        z = (row - 1.5) * 42;
      block(assembly, "Snow cap tile", m.snow, x, 160, z, 46.6, 16, 41.8, 1.75);
      if (row === 3 && (col === 1 || col === 2)) {
        cylinder(assembly, "Snow stud", m.white, x, 172, z, 12.7, 8);
        relief(
          assembly,
          "Snow drip",
          m.snow,
          x,
          153,
          86,
          [
            [-21, 12],
            [21, 12],
            [21, -2],
            [20, -17, 9, -28, 1, -32],
            [-7, -31, -21, -19, -21, -2],
          ],
          8,
          1.45,
        );
      }
    }
  return assembly;
}
function gift(parent, m, side) {
  const paint = side < 0 ? m.green : m.blue;
  const pack = group(
    side < 0 ? "Green present" : "Blue present",
    parent,
    side * 122,
    334.7,
    9,
  );
  pack.rotation.z = -side * 0.065;
  for (const half of [-1, 1]) {
    const x = half * 22.3;
    block(pack, "Wrapping", paint, x, 10, 0, 44.1, 20, 47);
    block(pack, "Gold ribbon", m.yellow, x, 28, 0, 44.1, 16, 47, 1.1);
    block(pack, "Wrapping", paint, x, 45, 0, 44.1, 18, 47, 1.2);
    cylinder(pack, "Round stud", paint, x, 56.9, 5, 12, 6);
    const p = [
      [2, 55],
      [2, 62],
      [5, 78, 21, 92, 42, 92],
      [43, 81, 42, 70, 40, 55],
    ].map((a) => a.map((v, i) => (i % 2 ? v : half * v)));
    relief(pack, "Bow", m.yellow, 0, 0, -7, p, 11, 1.8);
  }
}
function santaBody(parent, m) {
  const body = group("Santa", parent);
  for (const sign of [-1, 1]) {
    const x = sign * 23.4;
    block(body, "Boot", m.black, x, 181, 9, 46.5, 26, 69, 4.7);
    cylinder(body, "Boot stud", m.black, x, 196.6, 27.5, 15, 5.5);
    for (let k = 0; k < 2; k++)
      block(
        body,
        "Trouser block",
        k ? m.scarlet : m.red,
        x,
        216.5 + 45 * k,
        -2,
        46.45,
        44.95,
        53,
        1.45,
      );
  }
  block(body, "Gold belt", m.amber, 0, 292, 0, 95, 16, 59, 1.5);
  block(body, "Coat", m.red, 0, 327.5, 0, 97, 55, 67, 2.1);
  for (const side of [-1, 1]) {
    const arm = group("Arm", body, side * 48, 320, 0);
    arm.rotation.z = -side * 0.065;
    block(arm, "Sleeve", m.red, side * 46, 0, 0, 92, 37.5, 49, 2.2);
    block(arm, "Cuff", m.ruby, side * 27, 0, 0, 11, 38, 51, 2);
    cylinder(arm, "Shoulder", m.scarlet, side * 16, 0, 4, 18.6, 66, "z");
    block(arm, "Outer sleeve", m.red, side * 72, 0, 0, 51.3, 39, 51, 2);
    if (side < 0) block(arm, "Mitten", m.white, -114, -1, 0, 34, 41, 50, 2.2);
    else
      relief(
        arm,
        "Mitten",
        m.white,
        97,
        0,
        0,
        [
          [1, -19],
          [16, -19],
          [35, -18, 38, 3, 28, 14],
          [24, 18, 17, 19],
          [1, 19],
        ],
        47,
        1.5,
      );
    gift(body, m, side);
  }
  block(body, "Face", m.skin, 0, 401, 0, 94, 98, 72, 2);
  for (const side of [-1, 1]) {
    const x = side * 22.25;
    cylinder(body, "White eye", m.white, x, 420, 39, 21.8, 7.8, "z");
    cylinder(body, "Pupil", m.eye, x + 2, 417.3, 44, 14.9, 3.8, "z");
    cylinder(body, "Catchlight", m.glint, x + 4, 414.6, 46.7, 4.85, 1.9, "z");
  }
  const beard = group("Beard", body, 0, 0, 40);
  relief(
    beard,
    "White beard",
    m.white,
    0,
    0,
    0,
    [
      [-45, 396],
      [45, 396],
      [44, 342],
      [34, 312],
      [23, 316],
      [10, 313],
      [-12, 313],
      [-35, 312],
      [-44, 341],
    ],
    12,
    1.5,
  );
  for (const sign of [-1, 1]) {
    relief(
      beard,
      "Side point",
      m.white,
      sign * 30,
      0,
      5,
      [
        [-15, 389],
        [15, 389],
        [15, 348],
        [13, 325, 1, 307],
        [0, 305, -2, 308],
        [-14, 325, -15, 349],
      ],
      9,
      1.55,
    );
    cylinder(beard, "Beard stud", m.white, sign * 22, 376, 13, 14.4, 8, "z");
  }
  relief(
    beard,
    "Center point",
    m.white,
    0,
    0,
    6,
    [
      [-16, 393],
      [16, 393],
      [16, 356],
      [13, 319, 2, 293],
      [0, 289, -2, 293],
      [-14, 319, -16, 356],
    ],
    8,
    1.7,
  );
  const hat = group("Hat", body, 0, 450, 0);
  block(hat, "White band", m.snow, 0, 9, 0, 95, 18, 78, 1.65);
  relief(
    hat,
    "Curved cap",
    m.red,
    0,
    0,
    0,
    [
      [-46, 20],
      [-1.4, 20],
      [-1.4, 81],
      [-25, 81, -46, 61, -46, 38],
    ],
    76,
    1.45,
  );
  block(hat, "Cap center", m.red, 23.5, 50, 0, 46.5, 64, 76, 1.45);
  relief(
    hat,
    "Hat tip",
    m.scarlet,
    0,
    0,
    0,
    [
      [48, 58],
      [87, 58],
      [83, 73, 65, 81, 48, 81],
    ],
    69,
    1.4,
  );
  cylinder(hat, "Pom attachment", m.ruby, 67, 48, 0, 14.6, 18);
  block(hat, "Pom", m.white, 67, 23, 0, 37, 39, 42, 15.8);
  relief(
    hat,
    "Inset on cap",
    m.mortar,
    -31.5,
    20,
    38.2,
    [
      [-6, 0],
      [-6, 6],
      [-6, 14, 6, 14, 6, 6],
      [6, 0],
    ],
    0.9,
    0.26,
  );
  cylinder(hat, "Top stud", m.red, 23, 83, 0, 6, 3);
}
// In the original scene Santa, including his chimney, is about 3/4 the height of the green tree.
export function createSanta({ height = 0.75 } = {}) {
  const root = group("Santa on chimney");
  const m = palette();
  snowBase(root, m);
  santaBody(root, m);
  root.scale.setScalar(height / 534.5);
  return root;
}
