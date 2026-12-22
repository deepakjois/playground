# Christmas at the window

A Three.js diorama of a winter window at night: Santa, a potted plant with an angel, a nativity sled and two paper firs, with snow falling outside the frosted pane. It renders with Three's `WebGPURenderer`, and the custom shading is written in TSL.

The scene was inspired by a real windowsill. Every object in it is modelled on the photograph below: the brick Santa on his chimney, the plant with a paper angel hanging from it, the wooden nativity sled on its crocheted mat, the dark and cream paper trees, the marble sill and the frosted window.

## Before and after

<table>
  <tr>
    <th>Before: the photograph</th>
    <th>After: the 3D scene</th>
  </tr>
  <tr>
    <td><img src="docs/reference-photo.jpg" alt="The original windowsill: a brick Santa on a chimney, a potted plant with a paper angel, a wooden nativity sled on a crocheted mat, and a dark and a cream paper tree on a marble sill in front of a frosted window." width="400"></td>
    <td><a href="Winter-Camera-Drift.mp4?raw=true"><img src="docs/film-preview.webp" alt="The same windowsill as a 3D scene at night, with snow falling outside the window. The camera circles it once." width="400"></a></td>
  </tr>
</table>

The animation is a small preview. [Download the full film](Winter-Camera-Drift.mp4?raw=true) (MP4, 20 s, 1080 × 1080, 9 MB).

## How it is organised

The code is split into three parts:

| Folder | What it does | Output |
| --- | --- | --- |
| `scene/` | The models, materials, lighting and snow. Plain Three.js, shared by the other two. | — |
| `web/` | The interactive viewer and its build. | `Winter-Diorama.html` |
| `video/` | Renders a camera move in Node, without a browser, and encodes it with FFmpeg. | `Winter-Camera-Drift.mp4` |

`web/` and `video/` each use `scene/` and never each other.

## Interactive viewer

```sh
npm ci
npm run build
open Winter-Diorama.html
```

Open **Winter-Diorama.html** in a browser with WebGPU. It works offline. Browsers without WebGPU get a message instead of the scene. The page has no controls: it shows the scene from the photo view, the same angle as the end of the film, with snow falling outside the frosted window. A still of that view is shown while the geometries and procedural textures load.

The snow always runs; it only pauses while the tab is hidden. Drag sideways or vertically, or focus the canvas and use the arrow keys, to turn the camera up to 18° either side and 9° up or down. Double-click or press Home to recentre. The camera is orthographic, so the window rails stay parallel.

| View | Azimuth | Elevation | Horizontal travel | Vertical travel |
| --- | ---: | ---: | ---: | ---: |
| Photo | 15° | 22.8° | ±18° | ±9° |

`npm run build` writes one standalone HTML file. It inlines Three.js, the scene code, the Three.js licence and the startup image (`web/cover.webp`). No runtime network requests are needed.

## Render the 20-second film

Use Node.js 20 or newer and an FFmpeg build with libx264 and ffprobe. With Homebrew, run `brew install node ffmpeg`.

```sh
npm ci
npm run video
open Winter-Camera-Drift.mp4
```

The film starts from the web viewer's photo view, zooms in a little, circles the diorama once and comes back to where it started. It is a silent square H.264 movie, 1080 × 1080 at 24 fps. Later renders get a numeric suffix rather than overwrite earlier takes. For a quick framing check, `npm run video:preview` fits the same move into a 3-second 540 × 540 draft at 8 fps. The snow advances at normal speed. For example, to customise a full render:

```sh
npm run video -- --seconds 20 --fps 30 --size 1440 --crf 18 --out Longer.mp4
```

- **How it works** — `video/render.js` runs Three's `WebGPURenderer` directly in Node on Dawn, Google's WebGPU implementation (the [`webgpu`](https://www.npmjs.com/package/webgpu) package, with prebuilt binaries for macOS, Linux and Windows). On macOS, Dawn uses Metal. Raw frames are piped into FFmpeg, and the backdrop gradient is composited on the CPU. The full film takes about 8 s on an M4 Pro.
- **Browser stand-ins** — Three is written for browsers. `video/gpu.js` provides the few browser globals that Three expects: empty classes for its `instanceof` checks, `requestAnimationFrame`, and a canvas whose WebGPU context draws into a texture that is read back after each frame.
- **Camera** — Edit `frameCamera` in `video/shot.js`. The turn eases in and out over the middle 84% of the film, and the zoom-in (`zoomIn`, 10%) fades in over the first quarter and out over the last. Zooming in further would crop the ornaments at some angles; at the diagonals the 10% already trims the corners of the slab. The camera samples the whole move from start to end whatever the frame rate, and the snow advances to the exact time `i / fps`. From behind, the pane is a flat surface in the average colour of the night sky painted on its room side.
- **Quality** — Videos are encoded at CRF 20 by default (about 9 MB for the 20 s film). Use `--crf 15` for near-lossless quality or `--crf 23` for a smaller file. Lower numbers mean higher quality.
- **README preview** — GitHub does not play videos stored in a repository, so the README shows a looping animated WebP made from the film. After a new render, run `npm run video:webp` to update it. It needs [`uv`](https://docs.astral.sh/uv/), which fetches Pillow for the script. The preview is always made from `Winter-Camera-Drift.mp4`; use `-- --film Other.mp4` for another take.
- **Interruptions** — Frames are not cached, so an interrupted render starts over. The partial movie is never left under the final name.

## The scene

```js
import { WebGPURenderer } from 'three/webgpu';
import { createScene, cameraPose, views } from './scene/index.js';

const renderer = new WebGPURenderer({ canvas, antialias: true, alpha: true });
await renderer.init();
const view = await createScene(renderer);
cameraPose(view.camera, views.photo.yaw, views.photo.elevation, width / height);
renderer.setAnimationLoop((now) => view.render(now / 1000));
```

`createScene` builds the lit scene on the renderer and returns `scene`, an orthographic `camera` and `render(time)`, which draws the scene with the snow at `time` seconds. Pass `{ reduced: true }` for a smaller shadow map and `snowResolution` for the width of the snow texture.

All models are Y-up. The origin is at the centre of the marble surface. One unit of the earlier individual model previews equals 650 layout units. The array for each object in `placement` contains X, Z and yaw in degrees. Edit placement before construction so the ground shadows and local shading follow the objects. The scene assumes a static layout. The key light's shadow map is drawn once.

- `arrangement.js` combines the five assemblies and background. The frame and stone share a width of 1586 units, which leaves the same few units of clearance beyond the white tree on the right as beyond the pot on the left. The narrower green fir provides clearance around the sled. The angel uses a shorter cord to leave space over the roof.
- `camera.js` defines the views (the viewer uses `photo`; `iso` is the isometric angle the film starts from), the horizontal and vertical clamps and the framing calculation.
- `lighting.js` sets up the night lighting, the studio environment, the shadows and the soft contact shadows under each object. It also gives three surfaces their own shading:
  - the night sky and the snow behind the frosted pane;
  - a broad reflection on the beech frame;
  - the moving reflection and the shading near the sill on the marble.
- `snowfall.js` draws the falling flakes into a texture that the frosted pane diffuses, with depth-dependent blur and camera parallax. Set `count`, `seed` or `resolution` in its options.
- `contact.js` gives the sled and Santa soft contact shading. It rasterises the parts into an occupancy volume and samples successively blurred copies of it next to each surface.
- `plant/leaf.js` adds warm light shining through the thin edges of the leaves.
- `diorama.models` exposes plant, santa, nativity, spruce and ivory. `diorama.sleigh.parts` exposes coaster, sled, house, mary, baby, joseph and donkey. The angel is available as `diorama.potted.angel`.
- `plant/`, `ornaments/`, `middle/`, `trees.js` and `background/` contain the editable geometries and materials. The scene uses the lighter meshes for foliage and yarn. Pass `quality: 'fine'` to `createDiorama` for more subdivisions.
- `check.js` (`npm test`) checks the floor supports, separation between assemblies, angel anchor, camera limits, parallel window rails and the default isometric projection.

The custom shading is written in TSL, Three's shader language for node materials, and set as each material's `outputNode`. Every material is a node material: `MeshStandardNodeMaterial` and so on. `WebGPURenderer` and TSL still change between Three releases, so the version is pinned (0.188.0). After an upgrade, compare renders from before and after: a changed TSL function can alter the shading without raising an error.

The hidden geometry and dimensions are visual estimates. If you change the artwork, replace `web/cover.webp` with a fresh render of the photo view on a transparent background before rebuilding. Frame it with `cameraPose` at the aspect of the fitted scene, so that the page's `object-fit: contain` lines it up with the live view at any window size.
