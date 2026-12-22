// The lit night scene, ready to render with a WebGPURenderer. Shared by the
// web viewer (web/) and the video renderer (video/).
import * as T from "three/webgpu";
import { createDiorama } from "./arrangement.js";
import { createSnowfall } from "./snowfall.js";
import { illuminate } from "./lighting.js";
export { cameraPose, views, clamp } from "./camera.js";

// reduced: smaller shadow map, for small screens. snowResolution: width of
// the snow texture in pixels. Returns the scene, an orthographic camera for
// cameraPose(), and render(time), which draws the scene with the snow at
// `time` seconds.
export async function createScene(
  renderer,
  { reduced = false, snowResolution = 1024 } = {},
) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 7000);
  const diorama = createDiorama();
  scene.add(diorama.root);
  const pane = diorama.background.window.getObjectByName("Frosted glass");
  const snow = createSnowfall(pane, { resolution: snowResolution });
  illuminate(scene, diorama, { reduced, snowTexture: snow.texture });

  // The first render after building the materials has no cast shadows: the
  // shadow map is only drawn properly once the renderer's animation loop has
  // moved on a frame. (renderer.compileAsync() leaves the shadows too dark.)
  renderer.render(scene, camera);
  for (let i = 0; i < 2; i++)
    await new Promise((ok) => self.requestAnimationFrame(ok));

  return {
    scene,
    camera,
    diorama,
    render(time) {
      snow.update(renderer, camera, time);
      renderer.render(scene, camera);
    },
  };
}
