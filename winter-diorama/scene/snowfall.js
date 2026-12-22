// Snow falling outside the window. The flakes are drawn into a texture the
// size of the pane (plus some overscan); the frosted glass shader in
// lighting.js diffuses that texture through the frost. Each flake is projected
// onto the pane along the camera direction, so the snow shows parallax as the
// view turns, and distant flakes are larger and softer.
//
// Each flake is an instanced quad. `corner` spans it from -1 to 1.
import * as T from "three/webgpu";
import {
  Fn,
  attribute,
  uniform,
  varying,
  vec2,
  vec4,
  float,
  sin,
  cos,
  exp,
  dot,
  floor,
  normalize,
  smoothstep,
} from "three/tsl";
import { random } from "./background/materials.js";

export function createSnowfall(
  pane,
  { seed = 221224, count = 151, resolution = 1024 } = {},
) {
  const { width, height } = pane.geometry.parameters;
  const target = new T.RenderTarget(
    resolution,
    Math.round((resolution * (height + 110)) / (width + 110)),
    {
      depthBuffer: false,
      stencilBuffer: false,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
    },
  );
  // Overscan so flakes enter and leave smoothly even when their centres are off the pane.
  target.texture.userData.crop = new T.Vector2(
    width / (width + 110),
    height / (height + 110),
  );
  const rand = random(seed),
    pos = [],
    params = [];
  for (let i = 0; i < count; i++) {
    const distance = rand();
    pos.push(
      (rand() - 0.5) * (width + 110),
      (rand() - 0.5) * (height + 110),
      -24 - 245 * distance,
    );
    const size = rand() ** 1.5;
    params.push(
      29 + size * 38 + rand() * 19,
      6.283185 * rand(),
      0.32 + rand() * 0.65,
      size,
    );
  }
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute(
    "corner",
    new T.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute(
    "flake",
    new T.InstancedBufferAttribute(new Float32Array(pos), 3),
  );
  geometry.setAttribute(
    "motion",
    new T.InstancedBufferAttribute(new Float32Array(params), 4),
  );
  geometry.instanceCount = count;

  const seconds = uniform(0),
    slope = uniform(new T.Vector2());
  const paneSize = vec2(width, height),
    period = paneSize.add(110),
    pixelScale = float(resolution / (width + 110)),
    targetSize = vec2(target.width, target.height);
  const flake = attribute("flake", "vec3"),
    motion = attribute("motion", "vec4"),
    corner = attribute("corner", "vec2");

  const t = seconds,
    phase = motion.y;
  const farFactor = flake.z.negate().sub(24).div(245);
  const sway = sin(phase.add(t.mul(motion.z)));
  const blur = farFactor.mul(farFactor);
  const vertex = Fn(() => {
    const breeze = sin(t.mul(0.38))
      .mul(12)
      .add(sin(t.mul(0.81).add(flake.x.mul(0.003))).mul(6));
    const p = flake.xy.toVar();
    p.x.addAssign(
      breeze
        .add(motion.w.mul(11).add(7).mul(sway))
        .add(t.mul(motion.z.mul(4).add(4))),
    );
    p.y.addAssign(
      motion.x
        .negate()
        .mul(t)
        .add(cos(phase.add(t.mul(0.72))).mul(3)),
    );
    // A ray from the flake to the orthographic camera intersects z=0 here.
    p.subAssign(flake.z.mul(slope));
    // Wrap around the overscanned pane: x - y·floor(x / y), which also wraps
    // negative values.
    const q = p.add(period.mul(0.5));
    p.assign(q.sub(period.mul(floor(q.div(period)))).sub(period.mul(0.5)));
    const radius = motion.w.mul(4.4).add(3).add(blur.mul(4.4));
    const pointSize = radius.mul(pixelScale).mul(4.9);
    return vec4(
      p.mul(2).div(period).add(corner.mul(pointSize).div(targetSize)),
      0,
      1,
    );
  });
  const strength = varying(
    motion.w
      .mul(0.32)
      .add(0.26)
      .mul(farFactor.mul(0.77).oneMinus())
      .mul(
        cos(phase.add(t.mul(0.83)))
          .mul(0.08)
          .add(0.92),
      ),
  );
  const softness = varying(blur);
  const direction = varying(normalize(vec2(sway.mul(0.26).add(0.12), 1)));
  const fragment = Fn(() => {
    // Position across the flake, y pointing down.
    const p = varying(corner).mul(vec2(1, -1)).toVar();
    p.subAssign(direction.mul(dot(p, direction)).mul(0.12));
    const r2 = dot(p, p);
    const core = exp(r2.negate().mul(softness.mul(-2.8).add(8.4)));
    const frost = exp(r2.mul(-3.1)).mul(0.19);
    const a = strength
      .mul(core.add(frost))
      .mul(smoothstep(0.72, 1, r2).oneMinus());
    return vec4(1, 1, 1, a);
  });
  const material = new T.NodeMaterial();
  Object.assign(material, {
    transparent: true,
    blending: T.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    vertexNode: vertex(),
    fragmentNode: fragment(),
  });
  const particles = new T.Mesh(geometry, material);
  particles.frustumCulled = false;
  const outside = new T.Scene(),
    flat = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  outside.add(particles);
  const eye = new T.Vector3(),
    local = new T.Quaternion();
  // Redraws the snow texture for the given camera and time in seconds. Call
  // before rendering the scene.
  function update(renderer, camera, time) {
    camera.getWorldDirection(eye);
    eye.applyQuaternion(pane.getWorldQuaternion(local).invert());
    slope.value.set(eye.x / eye.z, eye.y / eye.z);
    seconds.value = time;
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(outside, flat);
    renderer.setRenderTarget(previous);
  }
  return {
    update,
    texture: target.texture,
    dispose() {
      geometry.dispose();
      material.dispose();
      target.dispose();
    },
  };
}
