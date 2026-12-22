import * as T from "three/webgpu";
import { group, mesh } from "./geometry.js";
import { random, noise, tex } from "./materials.js";

function clayTexture(seed) {
  const rand = random(seed),
    n = noise(256, rand);
  const w = 1024,
    h = 512,
    pixels = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = x / w,
        v = y / h;
      const fleck = rand(),
        speck = rand();
      const cloud =
        14 * n(u * 15, v * 7) + 9 * n(50 * u, 23 * v) + 10 * n(174 * u, 76 * v);
      const throwing = 3 * n(5 * u, v * 145);
      const grain =
        15 * (rand() + rand() - 1) +
        (fleck < 0.012 ? rand() * 32 : 0) -
        (speck < 0.014 ? rand() * 40 : 0);
      const shade = 219 + cloud + throwing + grain;
      pixels.set([shade, shade - 2, shade - 4, 255], 4 * (x + y * w));
    }
  return tex(new Uint8Array(pixels.buffer), w, h);
}

export function createPot(seed = 17) {
  const pot = group("Terracotta");
  const grain = clayTexture(seed);
  const clay = new T.MeshStandardNodeMaterial({
    name: "Unglazed clay",
    color: 0xe9591f,
    emissive: 0x301000,
    map: grain,
    bumpMap: grain,
    bumpScale: 0.17,
    roughness: 0.75,
    vertexColors: true,
  });
  // Revolve the cross-section, including the inside of the lip and the foot.
  const profile = [
    [0, 0],
    [128, 0],
    [137, 0],
    [142, 1],
    [146, 4],
    [148, 8],
    [149, 14],
    [150, 22],
    [153, 48],
    [171, 188],
    [175, 226],
    [176, 239],
    [177, 242],
    [183, 242],
    [186, 243],
    [188, 246],
    [189, 250],
    [194.5, 328],
    [195, 334],
    [194, 339],
    [192, 342],
    [189, 344],
    [184, 345],
    [178, 345],
    [175, 344],
    [172, 342],
    [170, 338],
    [169, 332],
    [163, 250],
    [154, 224],
    [130, 28],
    [128, 22],
    [0, 22],
  ];
  const g = new T.LatheGeometry(
    profile.map((p) => new T.Vector2(...p)),
    160,
  );
  const { position: p, uv } = g.attributes,
    colors = [];
  for (let i = 0; i < p.count; i++) {
    const j = i % profile.length;
    const h = p.getY(i),
      r = profile[j][0];
    let tone =
      j >= 25 ? 0.35 + 0.5 * Math.exp(-Math.max(0, 342 - h) * 0.079) : 1;
    if (j < 13)
      tone *= 1 - 0.56 * Math.exp((h - 242) / 17) - 0.28 * Math.exp(-h / 20);
    if (j >= 12 && j <= 16) tone *= 0.73;
    if (j > 15 && j < 22) tone *= 0.93 + (0.1 * (h - 250)) / 95;
    colors.push(tone, tone * 0.94, tone * 0.93);
    uv.setXY(i, uv.getX(i), 0.13 + h / 542 + r / 1340);
  }
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  mesh(pot, "Pot and rolled lip", g, clay);
  const soil = new T.MeshStandardNodeMaterial({
    name: "Soil",
    color: 0x372115,
    roughness: 1,
    bumpMap: grain,
    bumpScale: 1.9,
  });
  mesh(
    pot,
    "Potting mix",
    new T.CylinderGeometry(168, 163, 14, 100),
    soil,
    0,
    305,
    0,
  );
  const rand = random(seed + 66);
  const chips = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardNodeMaterial({ roughness: 1 }),
    950,
  );
  const dummy = new T.Object3D();
  for (let i = 0; i < chips.count; i++) {
    const a = rand() * Math.PI * 2,
      r = Math.sqrt(rand()) * 163,
      f = 2 + rand() * 5;
    dummy.position.set(r * Math.cos(a), 311 + rand() * 1.8, r * Math.sin(a));
    dummy.rotation.set(rand() * 0.7, rand() * 6.28, rand() * 0.7);
    dummy.scale.set(f, f * 0.51, f * 0.85);
    dummy.updateMatrix();
    chips.setMatrixAt(i, dummy.matrix);
    chips.setColorAt(
      i,
      new T.Color(
        [0x241607, 0x48301c, 0x59351a, 0x322014, 0x4b2c14, 0x3e2418][i % 6],
      ),
    );
  }
  chips.name = "Soil grains";
  chips.receiveShadow = true;
  pot.add(chips);
  return pot;
}
