import * as T from "three/webgpu";
import { dimensions as d } from "./arrangement.js";
export const views = {
  iso: {
    yaw: 45,
    elevation: T.MathUtils.radToDeg(Math.atan(1 / Math.sqrt(2))),
    side: 18,
    tilt: 9,
  },
  // The angle at the end of the film (video/shot.js): nearly frontal, so the
  // sill and the window rails run almost level.
  photo: { yaw: 15, elevation: 22.764, side: 18, tilt: 9 },
};
export function clamp(view, dx, dy) {
  const v = views[view];
  return [
    v.yaw + T.MathUtils.clamp(dx, -v.side, v.side),
    v.elevation + T.MathUtils.clamp(dy, -v.tilt, v.tilt),
  ];
}
export function cameraPose(camera, yaw, elevation, aspect, padding = 1.074) {
  const a = T.MathUtils.degToRad(yaw),
    b = T.MathUtils.degToRad(elevation);
  const eye = new T.Vector3(
    Math.sin(a) * Math.cos(b),
    Math.sin(b),
    Math.cos(a) * Math.cos(b),
  );
  const center = new T.Vector3(0, (d.height - 84) / 2, 0);
  camera.position.copy(center).addScaledVector(eye, 3400);
  camera.lookAt(center);
  camera.updateMatrixWorld(true);
  // At near-frontal angles the outer branches extend beyond the slab.
  const w = Math.max(
    d.width * Math.cos(a) + d.depth * Math.sin(a),
    2 * (843 * Math.cos(a) - 74 * Math.sin(a)),
  );
  const h =
    (d.height + 84) * Math.cos(b) +
    (d.width * Math.sin(a) + d.depth * Math.cos(a)) * Math.sin(b);
  const size = padding * Math.max(w / aspect, h);
  camera.top = size / 2;
  camera.bottom = -size / 2;
  camera.left = (-size * aspect) / 2;
  camera.right = -camera.left;
  camera.updateProjectionMatrix();
}
