import * as T from "three/webgpu";
export function random(seed = 322) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function noise(size, rand) {
  const values = Float32Array.from({ length: size * size }, () => rand() - 0.5);
  const at = (x, y) => values[(x & (size - 1)) + size * (y & (size - 1))];
  const mix = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t);
  return (u, v) => {
    const x = Math.floor(u),
      y = Math.floor(v);
    return mix(
      mix(at(x, y), at(x + 1, y), u - x),
      mix(at(x, y + 1), at(x + 1, y + 1), u - x),
      v - y,
    );
  };
}

function tex(data, w, h, srgb = true) {
  const t = new T.DataTexture(data, w, h);
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function timber() {
  const w = 1024,
    h = 512,
    pixels = new Uint8ClampedArray(w * h * 4);
  const rand = random(721),
    n = noise(256, rand);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const u = i / w,
        v = j / h;
      const warp =
        v +
        0.028 * n(4 * u, 4 * v) +
        0.009 * n(8 * u, 8 * v) +
        0.0018 * n(32 * u, 32 * v);
      const a = n(4 * u, 32 * warp),
        b = n(12 * u, 96 * warp),
        c = n(32 * u, 256 * warp),
        d = n(64 * u, 512 * warp);
      const line = Math.pow(
        0.5 + 0.5 * Math.cos(2 * Math.PI * warp * 23 + 0.95 * a + 0.9 * b),
        12,
      );
      const pores =
        Math.max(0, d - 0.2) * Math.max(0, n(36 * u, 128 * warp) + 0.15);
      const shade =
        230 +
        13 * a +
        10 * b +
        18 * c +
        13 * d -
        7 * line -
        575 * pores +
        12 * (rand() - 0.5);
      pixels.set([shade + 3, shade, shade - 3, 255], 4 * (i + j * w));
    }
  return tex(new Uint8Array(pixels.buffer), w, h);
}

function cotton() {
  const w = 256,
    pixels = new Uint8ClampedArray(w * w * 4);
  const rand = random(823),
    n = noise(256, rand);
  for (let j = 0; j < w; j++)
    for (let i = 0; i < w; i++) {
      const u = i / w,
        v = j / w,
        strand = u * 3 - v * 3;
      const fleck = n(u * 8 + v * 8, 64 * strand);
      const level =
        221 +
        66 * fleck +
        54 * (rand() - 0.5) +
        13 * Math.cos(strand * Math.PI * 14) -
        76 * Math.pow(0.5 + 0.5 * Math.cos(strand * Math.PI * 2), 6);
      pixels.set([level, level, level, 255], (j * w + i) * 4);
    }
  return tex(new Uint8Array(pixels.buffer), w, w);
}

export function createMaterials() {
  const wood = timber(),
    thread = cotton();
  const grain = (name, color) =>
    new T.MeshStandardNodeMaterial({
      name,
      color,
      map: wood,
      bumpMap: wood,
      bumpScale: 0.21,
      roughness: 0.56,
    });
  const paint = (name, color) =>
    new T.MeshStandardNodeMaterial({
      name,
      color,
      bumpMap: wood,
      bumpScale: 0.11,
      roughness: 0.47,
    });
  const cord = (name, color) =>
    new T.MeshStandardNodeMaterial({
      name,
      color,
      map: thread,
      bumpMap: thread,
      bumpScale: 0.19,
      vertexColors: true,
      roughness: 0.68,
    });
  return {
    beech: grain("Beech", 0xffbd71),
    deck: grain("Maple", 0xffd18c),
    rail: grain("Honey beech", 0xffb25f),
    walnut: grain("Walnut", 0x7d3e21),
    // Same walnut; the roof beams brighten towards the top with vertex colours.
    roof: Object.assign(grain("Walnut", 0x7d3e21), { vertexColors: true }),
    sill: grain("Cherry", 0xaf5c30),
    manger: grain("Cradle", 0x8c4c28),
    skin: paint("Unpainted bead", 0xffca88),
    blue: paint("Blue", 0x068cbf),
    green: paint("Green", 0x0b9825),
    donkey: paint("Warm grey", 0xc3b4aa),
    yarn: cord("Chestnut cotton", 0x873f42),
    rim: cord("Braided border", 0x994e4d),
    core: paint("Inside the stitches", 0x4c2221),
  };
}
