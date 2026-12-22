import * as T from "three/webgpu";
import { group, mesh } from "./geometry.js";
const V = T.Vector3,
  Y = new V(0, 1, 0),
  tau = Math.PI * 2;
// A taut loop follows the convex envelope of the blade's cross section.
// Keep the two faces and both edges inside the loop, even when the leaf cups.
export function fitLoop(blade, t = 0.694) {
  const section = Array.from({ length: 192 }, (_, i) => {
    const a = (tau * i) / 192;
    return blade.point(t, -Math.cos(a), Math.sin(a));
  });
  const rim = section[0];
  const outward = rim.clone().sub(section[96]).setY(0).normalize();
  const along = new V().crossVectors(Y, outward).normalize();
  const knot = rim
    .clone()
    .addScaledVector(outward, 6.6)
    .addScaledVector(Y, -4.8);
  const wrap = [];
  for (let i = 0; i <= 180; i++) {
    const a = 0.06 + ((tau - 0.9) * i) / 180;
    const n = outward
      .clone()
      .multiplyScalar(Math.cos(a))
      .addScaledVector(Y, Math.sin(a));
    let support = section[0],
      value = -Infinity;
    for (const p of section) {
      const v = p.dot(n);
      if (v > value) {
        support = p;
        value = v;
      }
    }
    const q = support.clone().addScaledVector(n, 1.93);
    if (!wrap.length || wrap.at(-1).distanceTo(q) > 0.4) wrap.push(q);
  }
  return { wrap, along, outward, knot };
}

export function makeTie(angel, fit) {
  const { wrap, along, outward, knot } = fit;
  const tie = group("Leaf loop and knot", angel);
  // Points are specified in the plant frame. Cancel the ornament's local
  // transform so the same toggle controls the ornament and the entire tie.
  angel.updateMatrix();
  angel.matrix
    .clone()
    .invert()
    .decompose(tie.position, tie.quaternion, tie.scale);
  const pos = (x, y, z) =>
    knot
      .clone()
      .addScaledVector(along, x)
      .addScaledVector(Y, y)
      .addScaledVector(outward, z);
  const gold = angel.getObjectByName("Twisted hanger").material;
  function cord(name, points, r, n) {
    const path = new T.CatmullRomCurve3(points);
    path.arcLengthDivisions = 1200;
    // Paired fine fibres follow the frame of the cord without pinching at turns.
    const frames = path.computeFrenetFrames(n, false);
    const length = path.getLength();
    for (const sign of [-1, 1]) {
      const strand = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          angle = (t * length * tau) / 6.7;
        strand.push(
          path
            .getPointAt(t)
            .addScaledVector(
              frames.normals[i],
              sign * r * 0.36 * Math.cos(angle),
            )
            .addScaledVector(
              frames.binormals[i],
              sign * r * 0.36 * Math.sin(angle),
            ),
        );
      }
      const thread = new T.CatmullRomCurve3(strand);
      thread.arcLengthDivisions = n * 2;
      mesh(tie, name, new T.TubeGeometry(thread, n, r * 0.68, 8, false), gold);
    }
  }
  // The standing end climbs over the blade. The free end returns underneath,
  // turns twice around the drop, then tucks back and leaves a short tail.
  const body = [
    pos(0, -2, 0),
    pos(0, 1, 0.1),
    pos(0.15, 3.8, -1.7),
    ...wrap,
    pos(-1.6, 2.4, -3.3),
  ];
  for (let j = 0; j <= 54; j++) {
    const a = -Math.PI * 0.78 + (j / 54) * Math.PI * 4.06;
    body.push(
      pos(3.12 * Math.cos(a), 2.1 - (j / 54) * 6.75, 3.13 * Math.sin(a)),
    );
  }
  body.push(
    pos(-3.85, -4.45, 1.2),
    pos(-2.6, -2.5, 4.35),
    pos(0.16, 0.3, 4.48),
    pos(2.9, 2.91, 2.77),
    pos(5.18, 2.12, 0.52),
    pos(6.7, -0.85, 0.45),
    pos(8.81, -4.65, 1.17),
    pos(11.9, -7.6, 1.9),
  );
  cord("Gold loop and side hitch", body, 1.64, 706);
  const cap = new T.SphereGeometry(1.43, 12, 8);
  cap.translate(...body.at(-1).toArray());
  mesh(tie, "Cord end", cap, gold);
  return tie;
}
