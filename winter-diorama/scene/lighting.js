import * as T from "three/webgpu";
import {
  Fn,
  uv,
  texture,
  vec2,
  vec3,
  vec4,
  exp,
  dot,
  mix,
  min,
  max,
  abs,
  pow,
  clamp,
  length,
  reflect,
  smoothstep,
  output,
  normalWorld,
  positionWorld,
  cameraWorldMatrix,
} from "three/tsl";
import { dimensions as d } from "./arrangement.js";
// Lights the diorama for night and adds the custom shading of the frosted
// pane, the beech frame and the marble. snowTexture comes from createSnowfall.
export function illuminate(scene, diorama, { reduced = false, snowTexture }) {
  const { floor, window: frameModel, spec } = diorama.background;
  function studioMap() {
    const w = 256,
      h = 128,
      data = new Float32Array(w * h * 4);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const u = i / w,
          v = j / h;
        let l = 0.13 + 0.33 * v;
        if (
          v > 0.41 &&
          v < 0.84 &&
          (Math.abs(u - 0.19) < 0.077 || Math.abs(u - 0.6) < 0.06)
        )
          l = 3.0;
        if (
          v > 0.28 &&
          v < 0.72 &&
          (Math.abs(u - 0.415) < 0.038 || Math.abs(u - 0.84) < 0.045)
        )
          l = 1.6;
        if (v > 0.84) l = 1.5;
        data.set([l * 1.05, l, l * 0.93, 1], (j * w + i) * 4);
      }
    const map = new T.DataTexture(data, w, h, T.RGBAFormat, T.FloatType);
    map.needsUpdate = true;
    map.mapping = T.EquirectangularReflectionMapping;
    return map;
  }
  scene.environment = studioMap();
  scene.environmentIntensity = 0.22;
  function lamp(x, y, z, color, intensity) {
    const l = new T.DirectionalLight(color, intensity);
    l.position.set(x, y, z);
    scene.add(l);
    return l;
  }

  // Night: warm lamplight from inside, cool moonlight from the window side.
  const key = lamp(-960, 1650, -1120, 0xffdfaa, 3.0);
  key.target.position.set(0, 245, 0);
  scene.add(key.target);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(reduced ? 1280 : 2048);
  Object.assign(key.shadow.camera, {
    left: -1050,
    right: 1050,
    bottom: -980,
    top: 980,
    near: 50,
    far: 3800,
  });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.radius = 9.0;
  key.shadow.intensity = 0.59;
  key.shadow.normalBias = 0.72;
  key.shadow.bias = -0.00015;
  // Nothing moves, so the shadow map is drawn once.
  key.shadow.autoUpdate = false;
  key.shadow.needsUpdate = true;
  frameModel.traverse((o) => {
    o.castShadow = false;
  });
  lamp(-500, 530, 700, 0xffd69f, 1.45); // fill
  lamp(720, 460, 580, 0xffedde, 0.83); // right
  lamp(590, 620, -500, 0x93bdff, 1.45); // rim
  scene.add(new T.HemisphereLight(0xc0d5ff, 0xffb378, 0.42));

  // The night sky behind the frosted pane, with the falling snow diffused
  // through the frost. Replaces the lit colour of the glass.
  const glass = frameModel.getObjectByName("Frosted glass").material;
  const crop = snowTexture.userData.crop;
  glass.outputNode = Fn(() => {
    const p = uv();
    const frost = texture(glass.map, p).g;
    const q = p.sub(vec2(0.21, 0.76)).mul(vec2(2.5, 1.9));
    const haze = exp(dot(q, q).negate());
    const sky = mix(
      vec3(0.055, 0.122, 0.206),
      vec3(0.008, 0.025, 0.065),
      smoothstep(0.04, 1, p.y),
    )
      .add(haze.mul(vec3(0.063, 0.108, 0.157)))
      .mul(frost.mul(1.05).add(0.29))
      .toVar();
    // Retain the recessed edge of the original pane.
    const edge = min(p, p.oneMinus()).mul(vec2(1.95, 1));
    sky.mulAssign(
      smoothstep(0, 0.048, min(edge.x, edge.y)).mul(0.42).add(0.58),
    );
    // Render-target uv (0, 0) is the top-left of the snow image.
    const snowUV = vec2(p.x, p.y.oneMinus())
      .sub(0.5)
      .mul(vec2(crop.x, crop.y))
      .add(0.5);
    const scatter = texture(snowTexture, snowUV).r;
    const grain = clamp(frost.mul(0.49).add(0.65), 0.64, 1.12);
    const alpha = min(0.88, scatter.mul(grain).mul(0.74));
    return vec4(mix(sky, vec3(0.83, 0.94, 1), alpha), output.a);
  })();

  // Left edge of the frame and slab; the window light sits near it.
  const left = -d.width / 2;

  // A broad, soft reflection from the same cool patch that lights the pane.
  const beech = frameModel.getObjectByName("Head rail").material;
  beech.outputNode = Fn(() => {
    const n = normalWorld;
    const light = output.rgb.mul(max(0, n.y).mul(0.34).oneMinus()).toVar();
    const patch = positionWorld.xy
      .sub(vec2(left + 260, 685))
      .div(vec2(535, 352));
    const halo = exp(dot(patch, patch).negate());
    const softness = smoothstep(0, 0.68, abs(n.z.sub(0.7))).oneMinus();
    const highlight = pow(softness, 3);
    light.addAssign(
      halo
        .mul(vec3(0.16, 0.27, 0.54))
        .mul(abs(n.x).mul(0.24).add(0.14).add(highlight.mul(0.33))),
    );
    light.addAssign(highlight.mul(vec3(0.09, 0.07, 0.057)));
    light.mulAssign(vec3(0.7, 0.71, 0.74));
    light.addAssign(pow(max(0, n.y), 6).mul(vec3(0.045, 0.082, 0.135)));
    return vec4(light, output.a);
  })();

  // The broad reflection in the honed surface moves with the view. It fades
  // into ambient shadow at the foot of the sill and under the paper trees.
  const sillZ = (-spec.depth / 2 + spec.frameDepth) * 650;
  const stone = floor.getObjectByName("Stone").material;
  const { spruce, ivory } = diorama.models;
  stone.outputNode = Fn(() => {
    const point = positionWorld;
    const level = max(0, normalWorld.y);
    const gap = max(0, point.z.sub(sillZ));
    const falloff = ({ position: c }, r) =>
      exp(pow(length(point.xz.sub(vec2(c.x, c.z))).div(r), 2).negate());
    const trees = falloff(spruce, 172)
      .mul(0.39)
      .add(falloff(ivory, 135).mul(0.34));
    const shadow = exp(gap.div(-65))
      .mul(0.3)
      .add(exp(gap.div(-9)).mul(0.3))
      .add(exp(gap.div(-196)).mul(0.13));
    // Towards the camera, in world space.
    const eye = vec3(0, 0, 1).transformDirection(cameraWorldMatrix);
    const reflected = reflect(eye.negate(), vec3(0, 1, 0));
    const hit = point.add(
      reflected.mul(max(0, gap.add(48)).div(max(0.05, reflected.z.negate()))),
    );
    const q = hit.xy.sub(vec2(left + 267, 490)).div(vec2(254, 274));
    const glow = exp(dot(q, q).negate()).mul(
      smoothstep(0, 0.25, reflected.z.negate()),
    );
    const band = smoothstep(-left - 270, -left + 5, abs(hit.x)).oneMinus();
    const sky = band
      .mul(smoothstep(0, 150, hit.y))
      .mul(smoothstep(620, 920, hit.y).oneMinus());
    const light = output.rgb
      .mul(mix(vec3(0.955, 0.988, 1), vec3(0.482, 0.502, 0.536), level))
      .toVar();
    light.addAssign(
      level.mul(
        glow
          .mul(vec3(0.051, 0.092, 0.166))
          .add(sky.mul(vec3(0.016, 0.047, 0.075))),
      ),
    );
    light.mulAssign(vec3(0.69, 0.75, 0.84));
    light.mulAssign(
      vec3(1).sub(
        shadow
          .add(trees)
          .mul(vec3(0.92, 1, 1))
          .mul(mix(0.04, 1, level)),
      ),
    );
    return vec4(light, output.a);
  })();

  function contact(
    parent,
    width,
    depth,
    alpha,
    power,
    level,
    offsetX = 0,
    offsetZ = 0,
    color = 0x502008,
  ) {
    const n = 192,
      data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const r =
          (Math.abs((x / n - 0.5) * 3) ** power +
            Math.abs((y / n - 0.5) * 3) ** power) **
          (1 / power);
        const v =
          (0.65 / (1 + Math.exp((r - 0.988) * 25)) +
            0.3 * Math.exp(-((r / 0.985) ** 2))) *
          T.MathUtils.smoothstep(1.48 - r, 0, 0.32);
        data.set([255, 255, 255, 255 * v], 4 * (x + y * n));
      }
    const m = new T.DataTexture(data, n, n);
    m.needsUpdate = true;
    m.magFilter = m.minFilter = T.LinearFilter;
    const plane = new T.Mesh(
      new T.PlaneGeometry(width * 3, depth * 3),
      new T.MeshBasicNodeMaterial({
        color,
        transparent: true,
        map: m,
        opacity: alpha,
        depthWrite: false,
      }),
    );
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(offsetX, level, offsetZ);
    parent.add(plane);
    return plane;
  }
  function ground(name, w, d, opacity, k = 2) {
    const m = diorama.models[name];
    const g = new T.Group();
    g.rotation.copy(m.rotation);
    g.position.copy(m.position);
    scene.add(g);
    contact(g, w, d, opacity, k, 0.48);
  }
  ground("santa", 128, 90, 0.78, 10);
  ground("plant", 154, 154, 0.91);
  ground("nativity", 289, 289, 0.87);
  ground("spruce", 110, 110, 0.78);
  ground("ivory", 90, 90, 0.69);
  // The dark pool under the whole diorama.
  contact(
    scene,
    d.width * 0.535,
    d.depth * 0.55,
    0.91,
    12,
    -84.4,
    11,
    12,
    0x030711,
  );
}
