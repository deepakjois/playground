import * as T from "three/webgpu";
import { createTree } from "./trees.js";
import { createBackground } from "./background/window.js";
import { createNativity } from "./middle/nativity.js";
import { createSanta } from "./ornaments/santa.js";
import { createPlant } from "./plant/plant.js";
import { contactShading } from "./contact.js";
// The slab is centred on the origin. It extends past the white tree's widest
// branches by the same 3 units as past the rim of the pot on the left.
export const dimensions = { width: 1586, depth: 926, height: 830, frame: 90 };
export const placement = {
  plant: [-595, -117, 42],
  santa: [-509, 279, 36],
  nativity: [-68, 164, 26],
  spruce: [245, -141, 7],
  ivory: [600, 74, 3],
};
export function createDiorama({ quality = "lite", shading = true } = {}) {
  const root = new T.Group();
  root.name = "Christmas at the window";
  const { width, depth, height, frame } = dimensions;
  const background = createBackground({
    width: width / 650,
    depth: depth / 650,
    height: height / 650,
    frameDepth: frame / 650,
    railWidth: 68 / 650,
  });
  background.root.scale.setScalar(650);
  root.add(background.root);
  const potted = createPlant({
    scale: 1,
    withAngel: true,
    quality,
    cordLength: 145,
  });
  const santa = createSanta({ height: 478 });
  const sleigh = createNativity({ quality, scale: 0.89 });
  const spruce = createTree("spruce", { height: 676 });
  const ivory = createTree("ivory", { height: 508 });
  spruce.scale.x = spruce.scale.z = 0.591;
  const models = {
    plant: potted.root,
    santa,
    nativity: sleigh.root,
    spruce,
    ivory,
  };
  if (shading) {
    const { coaster, ...carved } = sleigh.parts;
    contactShading(sleigh.root, Object.values(carved), {
      grid: [320, 256],
      strength: 1.14,
      // Painted figures and the coaster's stitches stand off the floor.
      ground: (m) =>
        (m.vertexColors && m.name !== "Walnut") ||
        m.name === "Inside the stitches"
          ? 0
          : 1.28,
      floorLevel: coaster.visible ? 35 : 0,
      sledShadow: true,
    });
    contactShading(santa, [santa], {
      grid: [384, 288],
      strength: 1.1,
      ground: () => 0.95,
    });
  }
  for (const [id, model] of Object.entries(models)) {
    const [x, z, yaw] = placement[id];
    model.position.set(x, 0, z);
    model.rotation.y = T.MathUtils.degToRad(yaw);
    root.add(model);
  }
  sleigh.root.updateMatrixWorld(true);
  sleigh.root.position.y -= new T.Box3().setFromObject(
    sleigh.parts.coaster,
    true,
  ).min.y;
  root.updateMatrixWorld(true);
  return { root, models, background, potted, sleigh };
}
