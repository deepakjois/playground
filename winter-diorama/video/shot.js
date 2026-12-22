// The filmed shot: from the web viewer's photo view, the camera zooms in a
// little, circles the diorama once and comes back to where it started. Edit
// the camera move here.
import { cameraPose, views } from "../scene/index.js";

// Radial night backdrop composited behind the transparent render, the same
// gradient as the web page. Centre and radii are fractions of the frame size.
export const backdrop = {
  cx: 0.47,
  cy: 0.42,
  rx: 0.53 * Math.SQRT2,
  ry: 0.58 * Math.SQRT2,
  stops: [
    [0, "#323f56"],
    [0.42, "#1a2639"],
    [0.77, "#0d1421"],
    [1, "#080d16"],
  ],
};

const { yaw, elevation } = views.photo;
// Zooming in by more than about 10% would crop the ornaments at some angles;
// at the diagonals this already trims the corners of the slab.
const zoomIn = 0.1;
const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// Starts and stops at rest, with no jolt.
const smootherstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * t * (t * (6 * t - 15) + 10);
};

// Poses the camera at t, from 0 (start) to 1 (end), for a square frame. The
// first and last frames are the photo view as the web viewer frames it.
export function frameCamera(camera, t) {
  // The full framing of the start view; it fits the scene at every angle.
  cameraPose(camera, yaw, elevation, 1);
  const fit = camera.top * 2;
  const zoom = smoothstep(0, 0.25, t) * (1 - smoothstep(0.75, 1, t));
  const turn = smootherstep(0.08, 0.92, t);
  cameraPose(camera, yaw + 360 * turn, elevation, 1);
  const span = fit * (1 - zoomIn * zoom);
  camera.left = camera.bottom = -span / 2;
  camera.right = camera.top = span / 2;
  camera.updateProjectionMatrix();
}
