// Renders the film without a browser: Three's WebGPURenderer on Dawn (Metal
// on macOS), with frames piped straight into FFmpeg.
//
//   npm run video
//   npm run video -- --seconds 20 --fps 30 --size 1440 --crf 18 --out Longer.mp4
import { createRenderer } from "./gpu.js"; // first: sets up the browser globals
import { createScene } from "../scene/index.js";
import { frameCamera } from "./shot.js";
import { videoOptions, encodeVideo } from "./encode.js";

const options = videoOptions();
const { size, fps, frames } = options;
const { renderer, readPixels, info } = await createRenderer(size, size, {
  antialias: true,
  alpha: true,
});
console.log(info);
const view = await createScene(renderer, { snowResolution: 1420 });
await encodeVideo(options, async (i) => {
  // The camera covers the whole move whatever the frame rate; the snow runs
  // in real time.
  frameCamera(view.camera, i / (frames - 1));
  view.render(i / fps);
  return readPixels();
});
// The renderer's animation loop would keep Node running.
process.exit(0);
