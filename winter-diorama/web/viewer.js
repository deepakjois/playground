// The interactive viewer (Winter-Diorama.html): the photo view of the scene,
// with snow falling. Drag or use the arrow keys to turn the camera within
// limits; double-click or press Home to recentre. Needs WebGPU.
import { WebGPURenderer } from "three/webgpu";
import { createScene, cameraPose, views, clamp } from "../scene/index.js";
const canvas = document.querySelector("canvas"),
  status = document.querySelector("#status");

async function start() {
  // Without this check, WebGPURenderer.init() would quietly switch to Three's
  // built-in WebGL 2 backend. This page supports WebGPU only.
  if (!(await navigator.gpu?.requestAdapter()))
    throw new Error("WebGPU is not available");
  const reduced = innerWidth < 700;
  const r = new WebGPURenderer({ canvas, antialias: true, alpha: true });
  await r.init();
  const view = await createScene(r, {
    reduced,
    snowResolution: reduced ? 768 : 1152,
  });
  const { camera } = view;
  const { yaw, elevation } = views.photo;
  let offset = [0, 0],
    drag = null,
    time = 0,
    previous = null,
    moved = true,
    frame = 0;

  // The snow runs at up to 30 fps; the camera updates as soon as it moves.
  function draw(now) {
    frame = 0;
    if (previous !== null) {
      const elapsed = now - previous;
      if (!moved && elapsed < 1000 / 30 - 1) return queue();
      time += Math.min(0.1, elapsed / 1000);
    }
    previous = now;
    if (moved) {
      const [y, e] = clamp("photo", ...offset);
      cameraPose(camera, y, e, innerWidth / innerHeight);
      moved = false;
    }
    view.render(time);
    document.getElementById("cover").hidden = true;
    status.hidden = true;
    queue();
  }
  function queue() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function refresh() {
    moved = true;
    queue();
  }
  document.addEventListener("visibilitychange", () => {
    previous = null;
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else queue();
  });
  function resize() {
    r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    r.setSize(innerWidth, innerHeight, false);
    refresh();
  }
  function rotate(x, y) {
    const [a, b] = clamp("photo", x, y);
    offset = [a - yaw, b - elevation];
    refresh();
  }
  function recentre() {
    offset = [0, 0];
    drag = null;
    refresh();
  }
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = [e.clientX, e.clientY, ...offset];
  };
  canvas.onpointermove = (e) => {
    if (!drag || !e.isPrimary) return;
    const [x, y, a, b] = drag;
    const rate = 52 / Math.min(innerWidth, innerHeight);
    rotate(a - (e.clientX - x) * rate, b + (e.clientY - y) * rate * 0.63);
    drag = [e.clientX, e.clientY, ...offset];
  };
  canvas.onlostpointercapture = () => (drag = null);
  canvas.ondblclick = recentre;
  canvas.onkeydown = (e) => {
    const delta = {
      ArrowLeft: [-2, 0],
      ArrowRight: [2, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    }[e.key];
    if (delta) {
      e.preventDefault();
      rotate(offset[0] + delta[0], offset[1] + delta[1]);
    }
    if (e.key === "Home") recentre();
  };
  addEventListener("resize", resize);
  resize();
}

// Starts after two frames so the cover image paints first.
requestAnimationFrame(() =>
  requestAnimationFrame(() =>
    start().catch((err) => {
      status.textContent = "This scene needs a browser with WebGPU.";
      console.error(err);
    }),
  ),
);
