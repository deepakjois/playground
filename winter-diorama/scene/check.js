import * as T from "three/webgpu";
import assert from "node:assert/strict";
import { createDiorama, dimensions as d } from "./arrangement.js";
import { views, clamp, cameraPose } from "./camera.js";
const { models, root, background, potted } = createDiorama({ shading: false });
root.updateMatrixWorld(true);
const V = T.Vector3;
const extents = new Map();
const errors = [];
// Build a hierarchy of triangle bounds only for meshes that can touch.
function build(faces) {
  const box = new T.Box3();
  for (const f of faces) box.union(f.box);
  if (faces.length <= 12) return { box, faces };
  const size = box.getSize(new V());
  const axis =
    size.x > size.z
      ? size.x > size.y
        ? "x"
        : "y"
      : size.z > size.y
        ? "z"
        : "y";
  faces.sort((a, b) => a.box.min[axis] - b.box.min[axis]);
  const i = faces.length >> 1;
  return { box, l: build(faces.slice(0, i)), r: build(faces.slice(i)) };
}
function hierarchy(m) {
  if (m.tree) return m.tree;
  const g = m.o.geometry,
    n = g.index?.count ?? g.attributes.position.count;
  const v = m.v,
    faces = [];
  for (let i = 0; i < n; i += 3) {
    const tri = [0, 1, 2].map((j) => v[g.index ? g.index.getX(i + j) : i + j]);
    faces.push({ tri, box: new T.Box3().setFromPoints(tri) });
  }
  return (m.tree = build(faces));
}
const ray = new T.Ray(),
  hit = new V();
function crosses(a, b) {
  for (let j = 0; j < 3; j++) {
    const p = a[j],
      q = a[(j + 1) % 3];
    ray.origin.copy(p);
    ray.direction.subVectors(q, p).normalize();
    if (
      ray.intersectTriangle(...b, false, hit) &&
      p.distanceToSquared(hit) <= p.distanceToSquared(q)
    )
      return true;
  }
  return false;
}
function overlap(a, b) {
  if (!a.box.intersectsBox(b.box)) return false;
  if (a.l) return overlap(b, a.l) || overlap(b, a.r);
  if (b.l) return overlap(a, b.l) || overlap(a, b.r);
  for (const f of a.faces)
    for (const g of b.faces)
      if (
        f.box.intersectsBox(g.box) &&
        (crosses(f.tri, g.tri) || crosses(g.tri, f.tri))
      )
        return true;
  return false;
}
const entries = Object.entries(models);
for (const [id, m] of entries) {
  const list = [],
    box = new T.Box3(),
    foot = new T.Box3();
  m.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const p = o.geometry.attributes.position;
    const v = Array.from({ length: p.count }, (_, i) =>
      new V().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld),
    );
    const b = new T.Box3().setFromPoints(v);
    box.union(b);
    for (const a of v) if (a.y < 1) foot.expandByPoint(a);
    list.push({ o, v, box: b });
  });
  console.log(
    id,
    box.min.y,
    box.min.toArray().map(Math.round),
    box.max.toArray().map(Math.round),
    foot.min.toArray().map(Math.round),
    foot.max.toArray().map(Math.round),
  );
  if (
    Math.abs(box.min.y) > 0.01 ||
    foot.min.x < -d.width / 2 + 9 ||
    foot.max.x > d.width / 2 - 9 ||
    foot.max.z > d.depth / 2 - 9 ||
    box.min.z < -d.depth / 2 + d.frame
  )
    errors.push(id + " out of bounds");
  for (const [name, prev] of extents) {
    for (const a of list)
      for (const b of prev) {
        if (a.box.intersectsBox(b.box) && overlap(hierarchy(a), hierarchy(b)))
          errors.push([
            id,
            a.o.name,
            name,
            b.o.name,
            hit.clone().toArray().map(Math.round),
          ]);
      }
  }
  extents.set(id, list);
}
console.log(errors.slice(0, 12));
assert.equal(errors.length, 0);
const anchor = potted.angel.getObjectByName("Suspension point");
assert(
  potted.hook
    .getWorldPosition(new V())
    .distanceTo(anchor.getWorldPosition(new V())) < 1e-4,
);
const cam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 7000);
const bkg = new T.Box3().setFromObject(background.root, true);
for (const view in views) {
  for (const a of [-90, 0, 90])
    for (const e of [-90, 0, 90]) {
      const [yaw, pitch] = clamp(view, a, e);
      assert(Math.abs(yaw - views[view].yaw - Math.sign(a) * 18) < 1e-6);
      assert(Math.abs(pitch - views[view].elevation - Math.sign(e) * 9) < 1e-6);
      assert(
        Math.abs(yaw - views[view].yaw) <= 18.001 &&
          Math.abs(pitch - views[view].elevation) <= 9.001,
      );
      for (const aspect of [0.45, 1, 1.8]) {
        cameraPose(cam, yaw, pitch, aspect);
        const p = (v) => v.clone().project(cam);
        const proj = bkg
          .clone()
          .applyMatrix4(
            cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse),
          );
        assert(
          proj.min.x >= -1 &&
            proj.max.x <= 1 &&
            proj.min.y >= -1 &&
            proj.max.y <= 1,
        );
        // The foliage can extend outside the slab, especially near a front view.
        const mvp = cam.projectionMatrix
          .clone()
          .multiply(cam.matrixWorldInverse);
        const point = new V();
        for (const [name, list] of extents) {
          let edge = 0;
          for (const { v } of list)
            for (const vertex of v) {
              point.copy(vertex).applyMatrix4(mvp);
              edge = Math.max(edge, Math.abs(point.x), Math.abs(point.y));
            }
          assert(
            edge < 0.993,
            [view, name, yaw, pitch, aspect, edge].join(" "),
          );
        }
        const rail = (y) => p(new V(700, y, -370)).sub(p(new V(-700, y, -370)));
        assert(rail(0).distanceTo(rail(d.height)) < 1e-7);
        if (view === "iso" && a === 0 && e === 0 && aspect === 1) {
          const o = p(new V());
          const lengths = [new V(1, 0, 0), new V(0, 1, 0), new V(0, 0, 1)].map(
            (v) => {
              const delta = p(v).sub(o);
              return Math.hypot(delta.x, delta.y);
            },
          );
          assert(Math.max(...lengths) - Math.min(...lengths) < 1e-9);
        }
      }
    }
}
console.log(
  "Placement, support, cord attachment, projections and camera limits OK",
);
