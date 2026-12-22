# Winter diorama: technical notes

A Three.js scene rendered with `WebGPURenderer` (WebGPU only, no WebGL), with custom shading in TSL. It has two outputs: an interactive web page, and a film rendered in Node without a browser.

`scene/` is shared. `web/` and `video/` each use `scene/` and never import each other. Browser stand-ins for Node belong in `video/gpu.js` only.

## Commands

Needs Node.js 20 or newer. The film also needs FFmpeg with libx264 and ffprobe; the README preview needs `uv`.

| Command | Result |
| --- | --- |
| `npm ci` | Install dependencies |
| `npm test` | Check supports, gaps between objects, the angel's anchor, camera limits and projections. No GPU needed. |
| `npm run build` | `Winter-Diorama.html`: one standalone, offline page (git-ignored) |
| `npm run video` | `Winter-Camera-Drift.mp4`: 20 s, 1080 × 1080, 24 fps, CRF 20 |
| `npm run video:preview` | `Preview.mp4`: the same move in 3 s at 540 × 540, for checking framing |
| `npm run video:webp` | `docs/film-preview.webp`: the looping preview in the README |

`npm run video` takes `--seconds`, `--fps`, `--size`, `--crf` and `--out` after `--`. It never overwrites a film: if the file exists, the new one gets a numeric suffix.

## After a visual change

`npm test` does not look at pixels, so render and compare before and after. Then update the committed outputs that show the change:

1. Film: delete `Winter-Camera-Drift.mp4`, then `npm run video`.
2. README preview: `npm run video:webp`. It always reads `Winter-Camera-Drift.mp4` unless given `-- --film Other.mp4`.
3. Startup image: `web/cover.webp` is a still of the photo view on a transparent background, shown while the page loads. There is no script for it. Frame it with `cameraPose` at the aspect of the fitted scene, so that `object-fit: contain` lines it up with the live view at any window size.

## Scene

`createScene(renderer, { reduced, snowResolution })` in `scene/index.js` returns `scene`, `camera`, `diorama` and `render(time)`, with the snow at `time` seconds. Pose the camera with `cameraPose`.

- Y is up and the origin is the centre of the marble surface. `placement` in `arrangement.js` holds X, Z and yaw in degrees for each object. Edit it before construction so that the shadows and shading follow.
- The layout is static, and the key light's shadow map is drawn once.
- The slab and window are 1586 units wide, which leaves the same small margin beyond the white tree as beyond the pot.
- `camera.js` defines the views and their limits. The page and the film both start from `photo`; only `check.js` uses `iso`.
- `lighting.js` has the lights, the soft shadows under objects, and the shading of the window pane, beech frame and marble.
- `snowfall.js` draws the flakes into a texture that the frosted pane diffuses.
- `contact.js` shades the sled and Santa where parts meet, from an occupancy volume of those parts.
- `plant/`, `ornaments/`, `middle/`, `background/` and `trees.js` hold the geometry and base materials.
- The window pane's outer face is a flat colour, because the film passes behind it.

## Web page

`web/viewer.js` shows only the `photo` view, with no controls. Dragging and the arrow keys turn the camera within the limits; double-click and Home recentre it. The snow always runs, even with reduced motion requested. `WebGPURenderer` would silently fall back to WebGL 2, so the page checks for WebGPU first and shows a message if it is missing.

## Film

`video/render.js` runs Three in Node on Dawn (the `webgpu` package) and pipes raw frames into FFmpeg. The move is `frameCamera` in `video/shot.js`. Its zoom is limited to 10%: more would crop objects at some angles.

## Pitfalls

- Custom shading goes in each material's `outputNode`. Use node materials; `onBeforeCompile` and `ShaderMaterial` do not work with this renderer.
- `three` is pinned, because `WebGPURenderer` and TSL change between releases. A changed TSL function can alter the shading without an error, so compare renders after an upgrade. `video/gpu.js` also depends on how Three sets up its canvas.
- The first render has no cast shadows. `createScene` renders once and waits two animation frames to work around it.
- GitHub does not play videos stored in a repository, which is why the README uses an animated WebP.
