// Runs Three's WebGPURenderer in Node on Dawn (the `webgpu` package), which
// uses Metal on macOS. Three is written for browsers, so this provides the
// few browser globals it expects. Import it before three/webgpu.
import { create, globals } from "webgpu";

Object.assign(globalThis, globals);
const gpu = create([]);
Object.defineProperty(globalThis, "navigator", {
  value: { gpu, userAgent: "node" },
  configurable: true,
});
// Three only uses these in instanceof checks and the animation loop.
for (const name of [
  "HTMLCanvasElement",
  "HTMLImageElement",
  "HTMLVideoElement",
  "ImageBitmap",
  "ImageData",
  "OffscreenCanvas",
  "VideoFrame",
])
  globalThis[name] ??= class {};
globalThis.self ??= {
  requestAnimationFrame: (f) => setTimeout(() => f(performance.now()), 16),
  cancelAnimationFrame: clearTimeout,
};

const { WebGPURenderer } = await import("three/webgpu");

// Stands in for a canvas' GPUCanvasContext: the renderer draws its final
// output into `target`, which readPixels copies back to the CPU. Three calls
// configure() when it first needs the canvas, which may be the first render.
export async function createRenderer(width, height, parameters = {}) {
  // Texture-to-buffer copies need 256-byte aligned rows.
  const stride = Math.ceil((width * 4) / 256) * 256;
  let device, format, target, buffer;
  const context = {
    configure(config) {
      ({ device, format } = config);
      target?.destroy();
      target = device.createTexture({
        size: [width, height],
        format,
        usage:
          GPUTextureUsage.RENDER_ATTACHMENT |
          GPUTextureUsage.COPY_SRC |
          GPUTextureUsage.TEXTURE_BINDING,
      });
      buffer?.destroy();
      buffer = device.createBuffer({
        size: stride * height,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      });
    },
    unconfigure() {},
    getCurrentTexture: () => target,
  };
  const canvas = {
    width,
    height,
    style: {},
    addEventListener() {},
    removeEventListener() {},
    getContext: () => context,
  };
  const renderer = new WebGPURenderer({ canvas, context, ...parameters });
  await renderer.init();
  renderer.setSize(width, height, false);

  const pixels = new Uint8Array(width * height * 4);

  // RGBA bytes of the last frame, top row first. Values are premultiplied
  // when the renderer was created with alpha: true.
  async function readPixels() {
    const bgra = format.startsWith("bgra");
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer(
      { texture: target },
      { buffer, bytesPerRow: stride },
      [width, height],
    );
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const src = new Uint8Array(buffer.getMappedRange());
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const s = y * stride + x * 4,
          o = (y * width + x) * 4;
        pixels[o] = src[s + (bgra ? 2 : 0)];
        pixels[o + 1] = src[s + 1];
        pixels[o + 2] = src[s + (bgra ? 0 : 2)];
        pixels[o + 3] = src[s + 3];
      }
    buffer.unmap();
    return pixels;
  }

  const adapter = await gpu.requestAdapter();
  const { vendor, architecture, description } = adapter.info;
  return {
    renderer,
    readPixels,
    info: `WebGPU (Dawn): ${vendor} ${architecture}, ${description}`,
  };
}
