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

## How the code is organised

The scene is built with [Three.js](https://threejs.org) and split into three folders:

| Folder | What's inside | What it makes |
| --- | --- | --- |
| `scene/` | The windowsill itself: every object, the lighting and the snow. The other two folders share it. | |
| `web/` | A web page where you can drag to look around the scene. | `Winter-Diorama.html`, with `npm run build` |
| `video/` | The camera move that circles the scene, and the code that turns it into a film. | `Winter-Camera-Drift.mp4`, with `npm run video` |

Working on the code? The technical notes are in [AGENTS.md](AGENTS.md).
