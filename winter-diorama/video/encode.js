// Command line options, backdrop compositing and streaming H.264 encoding.
import { parseArgs } from "node:util";
import { spawn, execFileSync } from "node:child_process";
import { existsSync, renameSync, mkdirSync, rmSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { backdrop } from "./shot.js";

export function videoOptions() {
  const { values: opts } = parseArgs({
    options: {
      seconds: { type: "string", default: "20" },
      fps: { type: "string", default: "24" },
      size: { type: "string", default: "1080" },
      out: { type: "string", default: "Winter-Camera-Drift.mp4" },
      crf: { type: "string", default: "20" },
    },
  });
  const fps = Number(opts.fps),
    size = Number(opts.size),
    frames = Number(opts.seconds) * fps;
  if (
    !Number.isSafeInteger(frames) ||
    frames < 2 ||
    !Number.isSafeInteger(fps) ||
    fps <= 0 ||
    !Number.isSafeInteger(size) ||
    size % 2 ||
    size < 2 ||
    !/^(\d|[1-4]\d|5[01])$/.test(opts.crf) ||
    !opts.out.toLowerCase().endsWith(".mp4")
  )
    throw new Error(
      "Use a CRF from 0 to 51, an even size, a positive integer fps, a whole number of frames (at least 2) and an .mp4 output.",
    );
  return { fps, size, frames, crf: opts.crf, out: resolve(opts.out) };
}

// The backdrop gradient (see shot.js) in sRGB bytes.
function backdropPixels(size) {
  const hex = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const stops = backdrop.stops.map(([at, c]) => [at, hex(c)]);
  const bg = new Float32Array(size * size * 3);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - backdrop.cx * size) / (backdrop.rx * size),
        dy = (y + 0.5 - backdrop.cy * size) / (backdrop.ry * size);
      const d = Math.min(1, Math.hypot(dx, dy));
      let k = 1;
      while (k < stops.length - 1 && d > stops[k][0]) k++;
      const [a0, c0] = stops[k - 1],
        [a1, c1] = stops[k];
      const f = (d - a0) / (a1 - a0 || 1);
      for (let c = 0; c < 3; c++)
        bg[(y * size + x) * 3 + c] = c0[c] + (c1[c] - c0[c]) * f;
    }
  return bg;
}

// Renders every frame through renderFrame(i), which resolves to premultiplied
// RGBA bytes, top row first. Frames stream into FFmpeg; the finished movie is
// validated and never overwrites an earlier take.
export async function encodeVideo(
  { fps, size, frames, crf, out },
  renderFrame,
) {
  const bg = backdropPixels(size);
  mkdirSync(dirname(out), { recursive: true });
  const tmp = out.slice(0, -4) + ".partial.mp4";
  // Input is full-range sRGB; convert to limited-range BT.709 and tag it.
  const ffmpeg = spawn(
    "ffmpeg",
    [
      ...["-nostdin", "-v", "error", "-y"],
      ...["-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${size}x${size}`],
      ...["-framerate", String(fps), "-i", "pipe:0"],
      "-vf",
      "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p",
      ...["-an", "-c:v", "libx264", "-preset", "slow", "-crf", crf],
      ...["-color_range", "tv", "-colorspace", "bt709"],
      ...["-color_trc", "bt709", "-color_primaries", "bt709"],
      ...["-movflags", "+faststart", "-metadata", "title=Winter at the Window"],
      tmp,
    ],
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  const done = new Promise((ok, fail) =>
    ffmpeg.on("close", (code) =>
      code ? fail(new Error("ffmpeg exited with " + code)) : ok(),
    ),
  );
  const write = (buf) =>
    ffmpeg.stdin.write(buf)
      ? Promise.resolve()
      : new Promise((ok) => ffmpeg.stdin.once("drain", ok));

  const row = size * 4;
  const start = performance.now();
  for (let i = 0; i < frames; i++) {
    const pixels = await renderFrame(i);
    // Pixels are premultiplied, so composite as src + bg·(1-a).
    const frame = new Uint8ClampedArray(size * size * 3);
    for (let y = 0; y < size; y++) {
      const src = y * row;
      for (let x = 0; x < size; x++) {
        const s = src + x * 4,
          o = (y * size + x) * 3,
          inv = 1 - pixels[s + 3] / 255;
        frame[o] = pixels[s] + bg[o] * inv;
        frame[o + 1] = pixels[s + 1] + bg[o + 1] * inv;
        frame[o + 2] = pixels[s + 2] + bg[o + 2] * inv;
      }
    }
    await write(Buffer.from(frame.buffer));
    if (i === 0 || (i + 1) % 30 === 0 || i === frames - 1)
      console.log(`Rendered ${i + 1}/${frames}`);
  }
  ffmpeg.stdin.end();
  await done;
  const seconds = ((performance.now() - start) / 1000).toFixed(1);

  const [stream] = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        ...["-v", "error", "-select_streams", "v:0", "-of", "json"],
        ...[
          "-show_entries",
          "stream=nb_frames,duration,width,height,codec_name",
        ],
        tmp,
      ],
      { encoding: "utf8" },
    ),
  ).streams;
  if (
    +stream.nb_frames !== frames ||
    Math.abs(+stream.duration - frames / fps) > 0.001 ||
    stream.width !== size ||
    stream.height !== size ||
    stream.codec_name !== "h264"
  ) {
    rmSync(tmp, { force: true });
    throw new Error("Encoded movie failed validation.");
  }
  // Avoid overwriting an earlier take.
  let destination = out;
  for (let n = 2; existsSync(destination); n++)
    destination = out.slice(0, -4) + "-" + n + ".mp4";
  renameSync(tmp, destination);
  console.log(
    `Saved ${destination} (${stream.duration} s, rendered in ${seconds} s)`,
  );
}
