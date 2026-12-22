# Christmas at the window

A cosy winter windowsill, rebuilt as a 3D scene in the browser: a brick Santa on his chimney, a potted plant with a paper angel, a wooden nativity sled and two paper trees, with snow falling outside the frosted window.

It was inspired by a real windowsill, and every object is modelled on the photograph below.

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

The animation is a small preview. [Download the full film](Winter-Camera-Drift.mp4?raw=true) (20 seconds, 9 MB).

Each object in the photograph was modelled one by one with AI assistance and then put together to build the full scene.

<img src="docs/objects.png" alt="The 14 objects in the scene, each on its own: Santa on his chimney, a potted plant, a paper angel, a green and a cream paper tree, a crocheted coaster, a sled, a house, Mary, the baby in a manger, Joseph, a donkey, the frosted window and the marble sill." width="800">

## What you can do

Run `npm ci` once first (needs [Node.js](https://nodejs.org) 20 or newer). Then:

- **Build the web page:** `npm run build`, then open `Winter-Diorama.html` in a browser with WebGPU, such as Chrome
- **Make the film:** `npm run video` (needs [FFmpeg](https://ffmpeg.org))
- **Make a quick 3-second draft of the film:** `npm run video:preview` (needs FFmpeg)
- **Update the animation above from the film:** `npm run video:webp` (needs FFmpeg and [uv](https://docs.astral.sh/uv/))

## How the code is organised

The scene is built with [Three.js](https://threejs.org) and split into three folders:

| Folder | What's inside | What it makes |
| --- | --- | --- |
| `scene/` | The windowsill itself: every object, the lighting and the snow. The other two folders share it. | |
| `web/` | A web page where you can drag to look around the scene. | `Winter-Diorama.html` |
| `video/` | The camera move that circles the scene, and the code that turns it into a film. | `Winter-Camera-Drift.mp4` |

Working on the code? The technical notes are in [AGENTS.md](AGENTS.md).
