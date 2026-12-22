import * as THREE from "three/webgpu";

// Coordinates in thousandths of the height, measured from the tip downwards.
// Each profile describes ONE page, from its bound edge out to the gilded edge.
export const designs = {
  spruce: {
    color: 0x31582f,
    pages: 18,
    height: 1,
    thickness: 4.5,
    seed: 3821,
    outline: [
      [0, 0],
      [6, 0, 10, 3],
      [160, 145],
      [171, 158, 156, 161],
      [114, 166],
      [104, 168, 109, 182],
      [124, 236, 168, 269, 239, 288],
      [249, 291, 245, 303],
      [223, 349, 185, 375, 137, 390],
      [128, 392, 133, 403],
      [165, 466, 222, 504, 305, 521],
      [318, 523, 312, 535],
      [288, 580, 239, 613, 184, 625],
      [174, 628, 181, 639],
      [221, 698, 294, 729, 370, 745],
      [382, 748, 373, 758],
      [312, 829, 214, 860, 118, 845],
      [110, 843, 111, 853],
      [113, 903, 126, 946, 146, 988],
      [151, 1000, 137, 1000],
      [0, 1000],
    ],
    hearts: [
      [78, 118, 46],
      [149, 311, 56],
      [214, 537, 60],
      [244, 750, 63],
    ],
  },
  ivory: {
    color: 0xffedcc,
    pages: 24,
    height: 0.8,
    thickness: 4.1,
    seed: 8631,
    outline: [
      [0, 0],
      [6, 0, 10, 4],
      [154, 147],
      [165, 159, 153, 163],
      [110, 172],
      [100, 175, 104, 188],
      [124, 241, 172, 278, 234, 292],
      [245, 295, 241, 307],
      [218, 353, 184, 381, 135, 396],
      [126, 399, 131, 410],
      [163, 469, 220, 503, 302, 522],
      [314, 525, 308, 537],
      [285, 582, 237, 615, 184, 632],
      [175, 635, 182, 646],
      [224, 700, 297, 733, 369, 755],
      [380, 758, 371, 767],
      [305, 833, 219, 861, 116, 846],
      [108, 844, 109, 854],
      [111, 901, 126, 950, 149, 988],
      [154, 1000, 140, 1000],
      [0, 1000],
    ],
    hearts: [
      [76, 124, 44],
      [146, 318, 54],
      [211, 539, 57],
      [242, 754, 58],
    ],
  },
};

export function cutout(design) {
  const shape = new THREE.Shape();
  for (const [i, entry] of design.outline.entries()) {
    const points = entry.map((v, k) => (k % 2 ? 1000 - v : v));
    const verb = !i
      ? "moveTo"
      : ["lineTo", "quadraticCurveTo", "bezierCurveTo"][points.length / 2 - 1];
    shape[verb](...points);
  }
  shape.closePath();
  for (const [x, down, w] of design.hearts) {
    const y = 1000 - down;
    const heart = new THREE.Path();
    function arc(a, b, c, d, e, f) {
      heart.bezierCurveTo(
        x + a * w,
        y + b * w,
        x + c * w,
        y + d * w,
        x + e * w,
        y + f * w,
      );
    }
    heart.moveTo(x, y + w * 0.296);
    arc(-0.17, 0.598, -0.525, 0.46, -0.49, 0.158);
    arc(-0.47, -0.056, -0.212, -0.29, 0, -0.496);
    arc(0.212, -0.29, 0.47, -0.056, 0.49, 0.158);
    arc(0.525, 0.46, 0.17, 0.598, 0, 0.296);
    shape.holes.push(heart);
  }
  return shape;
}

function generator(seed) {
  return () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}

function texture(data, w, h, space = THREE.NoColorSpace) {
  const map = new THREE.DataTexture(data, w, h);
  map.colorSpace = space;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

// Estimate ambient visibility between pages. Trace a cosine-weighted hemisphere
// against the adjacent sheet, including holes. Both sides share the same bake.
function visibility(shape, count) {
  const w = 256,
    h = 512,
    mask = new Uint8Array(w * h),
    ao = new Float32Array(w * h);
  const { shape: rim, holes } = shape.extractPoints(16);
  for (const ring of [rim, ...holes]) {
    for (let j = 0; j < h; j++) {
      const y = ((j + 0.5) * 1000) / h;
      const spans = [];
      let prev = ring.at(-1);
      for (const curr of ring) {
        if (prev.y > y != curr.y > y)
          spans.push(
            ((prev.x + ((curr.x - prev.x) * (y - prev.y)) / (curr.y - prev.y)) *
              h) /
              1000,
          );
        prev = curr;
      }
      spans.sort((a, b) => a - b);
      for (let i = 0; i < spans.length; i += 2)
        for (let x = Math.round(spans[i]); x < Math.round(spans[i + 1]); x++)
          mask[j * w + x] ^= 1;
    }
  }
  const theta = (2 * Math.PI) / count,
    c = Math.cos(theta),
    s = Math.sin(theta);
  // Soften the transition between the bound core and exposed paper.
  const extent = new Float32Array(h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) if (mask[j * w + i]) extent[j] = i + 1;
  }
  const samples = 160;
  for (let n = 0; n < samples; n++) {
    const r = Math.sqrt((n + 0.5) / samples);
    const dx = r * Math.cos(2.39996323 * n),
      dy = r * Math.sin(2.39996323 * n),
      dz = Math.sqrt(1 - r * r);
    const denom = dz * c - dx * s;
    if (denom <= 0) continue;
    for (let i = 0; i < 201; i++) {
      const dist = ((i + 0.5) * s) / denom;
      const u = Math.floor(((i + 0.5) * dz) / denom);
      if (u >= w) continue;
      const delta = Math.round(dy * dist);
      for (let j = Math.max(0, -delta); j < Math.min(h, h - delta); j++)
        ao[j * w + i] += mask[(j + delta) * w + u];
    }
  }
  return (u, v) => {
    const row = Math.floor(v * h),
      col = Math.floor(u * w);
    const open = 1 - ao[row * w + col] / samples;
    let edge = 1;
    for (let j = -15; j <= 15; j += 3) {
      const n = Math.max(0, Math.min(h - 1, row + j));
      edge = Math.min(
        edge,
        Math.max(0, (col + 0.5) / Math.max(extent[n], 1)) + 0.017 * Math.abs(j),
      );
    }
    const distance = Math.max(0, (extent[row] - col) / h);
    return Math.min(
      1,
      open * 0.84 +
        Math.pow(edge, 3.8) * 0.46 +
        0.12 * Math.exp(-distance * 44),
    );
  };
}

// Seeded paper pulp, fine fibres, and metallic flecks. No image dependencies.
function stock(shape, design, pages, light) {
  const rand = generator(design.seed);
  const W = 512,
    H = 1024,
    values = new Uint8Array(W * H * 4);
  const exposure = visibility(shape, pages);
  const clamp = (x) => Math.max(0, Math.min(255, Math.round(x)));
  const pulp = new Float32Array(W * H);
  for (const size of [2, 6, 18, 40]) {
    const gridWidth = Math.ceil(W / size) + 1;
    const grid = Float32Array.from(
      { length: gridWidth * (Math.ceil(H / size) + 1) },
      () => rand() - 0.5,
    );
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let i = Math.floor(y / size) * gridWidth + Math.floor(x / size);
        const u = (x % size) / size,
          v = (y % size) / size;
        pulp[y * W + x] +=
          ((1 - u) * grid[i] + u * grid[i + 1]) * (1 - v) +
          ((1 - u) * grid[i + gridWidth] + u * grid[i + gridWidth + 1]) * v;
      }
  }
  for (let i = 0; i < 4800; i++) {
    const x = rand() * W,
      y = rand() * H,
      a = rand() * Math.PI,
      ink = (rand() - 0.5) * 3,
      len = 2 + rand() * 6;
    for (let j = 0; j < len; j++)
      pulp[
        Math.floor(y + j * Math.sin(a)) * W + Math.floor(x + j * Math.cos(a))
      ] += ink;
  }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      const vis = exposure(x / W, y / H);
      const tone = Math.pow(vis, 0.78);
      const grain =
        0.957 +
        0.038 * pulp[idx] +
        (rand() + rand() - 1) * (light ? 0.062 : 0.125);
      const f = light ? 0.59 + 0.46 * tone : 0.205 + 0.88 * tone;
      values.set(
        [
          clamp(255 * grain * f),
          clamp(255 * grain * f * (1 - (light ? 0.195 : 0.02) * (1 - tone))),
          clamp(255 * grain * f * (1 - (light ? 0.32 : 0.1) * (1 - tone))),
          255,
        ],
        4 * idx,
      );
    }
  const map = texture(values, W, H, THREE.SRGBColorSpace);
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  const noise = new Uint8Array(256 * 256 * 4),
    gilt = noise.slice();
  for (let i = 0; i < noise.length; i += 4) {
    const k = rand() * 255,
      sparkle = rand() ** 3,
      deep = rand();
    noise.set([k, k, k, 255], i);
    gilt.set(
      [
        255 * (0.78 + 0.22 * deep),
        136 + deep * 51 + sparkle * 65,
        48 + deep * 55 + sparkle * 94,
        255,
      ],
      i,
    );
  }
  const bump = texture(noise, 256, 256);
  bump.repeat.set(3.5, 7);
  const foil = texture(gilt, 256, 256, THREE.SRGBColorSpace);
  return [
    new THREE.MeshPhysicalNodeMaterial({
      specularIntensity: light ? 0.45 : 0.09,
      name: "Cotton paper",
      color: design.color,
      map,
      bumpMap: bump,
      bumpScale: 0.15,
      roughness: 0.92,
      metalness: 0,
    }),
    new THREE.MeshStandardNodeMaterial({
      name: "Gilded edge",
      map: foil,
      metalness: 0.63,
      roughness: 0.38,
      bumpMap: bump,
      bumpScale: 0.21,
      emissive: 0x9b5516,
      emissiveIntensity: 0.23,
    }),
  ];
}

function pageGeometry(shape, thickness) {
  const bevel = 1.08;
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thickness - 2 * bevel,
    bevelSegments: 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 10,
    steps: 1,
  });
  g.translate(0, 0, -(thickness / 2 - bevel));
  const { position, uv } = g.attributes;
  const edges = g.groups[1].start;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    if (i < edges) uv.setXY(i, x / 500, y / 1000);
    else uv.setXY(i, (x + 0.31 * y + z) / 165, (y - 0.31 * x + z) / 165);
  }
  return g;
}

/** Y-up, feet at (0,0,0). Height in world units. Independent of the viewer. */
export function createTree(kind = "spruce", options = {}) {
  const design = designs[kind];
  if (!Object.hasOwn(designs, kind))
    throw new RangeError("Choose spruce or ivory");
  const {
    height = design.height,
    pages = design.pages,
    irregularity = 1,
    thickness = design.thickness,
  } = options;
  if (
    ![height, thickness, irregularity].every(Number.isFinite) ||
    !Number.isInteger(pages) ||
    pages < 4 ||
    !(height > 0) ||
    !(thickness > 2.16)
  )
    throw new RangeError(
      "Expected pages >= 4, height > 0 and thickness > 2.16",
    );
  const tree = new THREE.Group();
  tree.name = kind;
  const shape = cutout(design);
  const g = pageGeometry(shape, thickness);
  g.computeBoundingBox();
  const bounds = g.boundingBox;
  const span = bounds.max.y - bounds.min.y;
  g.translate(0, -bounds.min.y, 0);
  g.scale(1000 / span, 1000 / span, 1000 / span);
  const materials = stock(shape, design, pages, kind === "ivory");
  const rand = generator(design.seed + 47);
  for (let i = 0; i < pages; i++) {
    const page = new THREE.Mesh(g, materials);
    page.name = kind + " / " + (i + 1);
    page.rotation.y =
      (2 * Math.PI * (i + (rand() - 0.5) * 0.29 * irregularity)) / pages;
    page.scale.x = 1 + (rand() - 0.5) * 0.031 * irregularity;
    page.castShadow = page.receiveShadow = true;
    tree.add(page);
  }
  tree.scale.setScalar(height / 1000);
  tree.userData = { height, pages, kind };
  return tree;
}

export function disposeTree(tree) {
  const page = tree.children[0];
  const maps = new Set();
  for (const material of page.material) {
    maps.add(material.map);
    maps.add(material.bumpMap);
    material.dispose();
  }
  for (const map of maps) map.dispose();
  page.geometry.dispose();
  tree.removeFromParent();
}
