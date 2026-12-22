import * as T from "three/webgpu";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
export function group(name, parent, x = 0, y = 0, z = 0) {
  const o = new T.Group();
  o.name = name;
  o.position.set(x, y, z);
  parent?.add(o);
  return o;
}
export function mesh(parent, name, g, material, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(g, material);
  o.name = name;
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}
export function block(parent, name, m, x, y, z, w, h, d, r = 1.6) {
  return mesh(parent, name, new RoundedBoxGeometry(w, h, d, 3, r), m, x, y, z);
}
export function cylinder(parent, name, m, x, y, z, r, h, axis = "y") {
  const g = new T.CylinderGeometry(r, r, h, 48);
  if (axis === "z") g.rotateX(Math.PI / 2);
  if (axis === "x") g.rotateZ(Math.PI / 2);
  return mesh(parent, name, g, m, x, y, z);
}
export function shapeOf(path) {
  const s = new T.Shape();
  path.forEach((p, i) =>
    s[
      !i
        ? "moveTo"
        : p.length === 2
          ? "lineTo"
          : p.length === 4
            ? "quadraticCurveTo"
            : "bezierCurveTo"
    ](...p),
  );
  s.closePath();
  return s;
}
export function relief(parent, name, m, x, y, z, path, depth, bevel = 1.4) {
  const shape = Array.isArray(path) ? shapeOf(path) : path;
  const g = new T.ExtrudeGeometry(shape, {
    curveSegments: 18,
    steps: 1,
    depth: depth - 2 * bevel,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 4,
  });
  g.translate(0, 0, -depth / 2 + bevel);
  return mesh(parent, name, g, m, x, y, z);
}
export function dispose(root) {
  const all = new Set();
  root.traverse((o) => {
    if (o.isMesh) {
      if (o.isInstancedMesh) all.add(o);
      all.add(o.geometry);
      for (const m of [].concat(o.material)) {
        all.add(m);
        for (const t of Object.values(m)) if (t?.isTexture) all.add(t);
      }
    }
  });
  all.forEach((r) => r.dispose());
  root.removeFromParent();
}
