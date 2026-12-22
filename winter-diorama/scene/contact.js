// Soft contact shading for the carved and stacked toys (the nativity sled and
// Santa). Each part is solid along its local Z direction, so rasterising the
// front and back depths of every part gives an occupancy volume. Wider and
// wider averages of that volume darken the surfaces next to nearby pieces.
import * as T from "three/webgpu";
import {
  Fn,
  If,
  uniform,
  texture3D,
  vec3,
  vec4,
  float,
  exp,
  exp2,
  abs,
  max,
  normalize,
  smoothstep,
  output,
  normalWorld,
  positionWorld,
} from "three/tsl";

const voxel = 2, // model units per voxel
  depth = 128; // voxels along Z

// root: the assembly, unplaced and unparented. parts: the pieces that occlude.
// Every material under root gets the shading.
//   grid: [x, y] voxels; strength: weight of the occluding pieces
//   ground(material): weight of the shading where pieces meet the floor
//   floorLevel: height of that floor in model units
//   sledShadow: the sled's own shadow on the coaster below it
export function contactShading(
  root,
  parts,
  { grid: [nx, ny], strength, ground, floorLevel = 0, sledShadow = false },
) {
  const voxels = voxelize(root, parts, nx, ny);
  const levels = mipLevels(voxels, nx, ny, depth);
  const offset = vec3(nx, 6 * voxel, depth),
    extent = vec3(nx * voxel, ny * voxel, depth * voxel);
  // Read once the assembly has been placed in the scene.
  const inverse = new T.Matrix4();
  const localFromWorld = uniform(inverse).onRenderUpdate(() =>
    inverse.copy(root.matrixWorld).invert(),
  );
  const materials = new Set();
  root.traverse((o) => {
    if (o.isMesh) materials.add(o.material);
  });
  for (const material of materials) {
    const groundWeight = ground(material);
    material.outputNode = Fn(() => {
      const p = localFromWorld.mul(vec4(positionWorld, 1)).xyz.toVar();
      const n = normalize(localFromWorld.mul(vec4(normalWorld, 0)).xyz).toVar();
      const field = p.add(offset).div(extent);
      const occluders = float(0).toVar();
      levels.forEach((level, k) => {
        const radius = exp2(float(k + 1)).mul(2);
        const uvw = field.add(n.mul(radius).mul(0.79).div(extent));
        const fade = smoothstep(
          0,
          0.11,
          abs(uvw.z.sub(0.5)).sub(0.48),
        ).oneMinus();
        occluders.addAssign(texture3D(level, uvw).r.mul(fade));
      });
      const groundContact = max(0, n.y)
        .oneMinus()
        .mul(exp(max(0, p.y.sub(floorLevel)).mul(-0.11)));
      const occlusion = occluders
        .mul(strength)
        .add(groundContact.mul(groundWeight));
      const light = output.rgb
        .mul(exp(vec3(0.85, 1, 1.13).mul(occlusion).negate()))
        .toVar();
      if (sledShadow && floorLevel > 0)
        If(p.y.greaterThan(0), () => {
          const under = smoothstep(113, 157, p.y)
            .oneMinus()
            .mul(smoothstep(-230, -105, p.x))
            .mul(smoothstep(195, 250, p.x).oneMinus());
          const shadow = under
            .mul(smoothstep(-60, 105, p.z).oneMinus())
            .mul(smoothstep(10, 40, p.y));
          light.mulAssign(vec3(1).sub(shadow.mul(vec3(0.56, 0.61, 0.65))));
        });
      return vec4(light, output.a);
    })();
  }
}

// Occupancy of the visible parts, 0–255 per voxel, in root's unscaled frame.
function voxelize(root, parts, nx, ny) {
  const nz = depth;
  const voxels = new Uint8Array(nx * ny * nz);
  const low = new Float32Array(nx * ny),
    high = new Float32Array(nx * ny);
  const p = new T.Vector3();
  function record(mesh) {
    const { position: pos } = mesh.geometry.attributes;
    const index = mesh.geometry.index;
    const v = new Float32Array(pos.count * 3);
    let minX = nx,
      minY = ny,
      maxX = 0,
      maxY = 0;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i)
        .applyMatrix4(mesh.matrixWorld)
        .divideScalar(voxel);
      const x = p.x + nx / 2 - 0.5,
        y = p.y + 6 - 0.5,
        z = p.z + nz / 2;
      v[i * 3] = x;
      v[i * 3 + 1] = y;
      v[i * 3 + 2] = z;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    low.fill(nz);
    high.fill(0);
    const length = index ? index.count : pos.count;
    for (let j = 0; j < length; j += 3) {
      const a = 3 * (index ? index.getX(j) : j),
        b = 3 * (index ? index.getX(j + 1) : j + 1),
        c = 3 * (index ? index.getX(j + 2) : j + 2);
      const ax = v[a],
        ay = v[a + 1],
        bx = v[b],
        by = v[b + 1],
        cx = v[c],
        cy = v[c + 1];
      const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (Math.abs(det) < 0.00001) continue;
      const x0 = Math.ceil(Math.min(ax, bx, cx)),
        x1 = Math.floor(Math.max(ax, bx, cx));
      const y0 = Math.ceil(Math.min(ay, by, cy)),
        y1 = Math.floor(Math.max(ay, by, cy));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const u = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / det,
            w = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / det;
          if (u < -0.00001 || w < -0.00001 || u + w > 1.00001) continue;
          const z = v[a + 2] * (1 - u - w) + v[b + 2] * u + v[c + 2] * w;
          const id = y * nx + x;
          low[id] = Math.min(low[id], z);
          high[id] = Math.max(high[id], z);
        }
    }
    for (let j = Math.ceil(minY); j <= maxY; j++)
      for (let i = Math.ceil(minX); i <= maxX; i++) {
        const id = j * nx + i;
        for (let k = Math.floor(low[id]); k < Math.ceil(high[id]); k++) {
          const value = Math.min(1, high[id] - k, k + 1 - low[id]);
          const m = k * nx * ny + id;
          voxels[m] = Math.max(voxels[m], Math.round(255 * value));
        }
      }
  }
  const scale = root.scale.clone();
  root.scale.setScalar(1);
  root.updateMatrixWorld(true);
  for (const part of parts)
    if (part.visible)
      part.traverse((child) => {
        if (child.isMesh) record(child);
      });
  root.scale.copy(scale);
  return voxels;
}

// Five successively halved, box-filtered copies of the volume, as separate
// textures. (The shading never samples full resolution, and the GPU's own 3D
// mipmaps are built slice by slice, which is wrong for a volume.)
function mipLevels(voxels, w, h, d) {
  let src = voxels;
  const out = [];
  for (let level = 1; level <= 5; level++) {
    const W = w >> 1,
      H = h >> 1,
      D = d >> 1;
    const next = new Uint8Array(W * H * D);
    for (let z = 0; z < D; z++)
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          let sum = 0;
          for (let k = 0; k < 8; k++)
            sum +=
              src[
                (2 * z + (k >> 2)) * w * h +
                  (2 * y + ((k >> 1) & 1)) * w +
                  2 * x +
                  (k & 1)
              ];
          next[z * W * H + y * W + x] = Math.round(sum / 8);
        }
    const t = new T.Data3DTexture(next, W, H, D);
    t.format = T.RedFormat;
    t.minFilter = t.magFilter = T.LinearFilter;
    t.needsUpdate = true;
    out.push(t);
    [src, w, h, d] = [next, W, H, D];
  }
  return out;
}
