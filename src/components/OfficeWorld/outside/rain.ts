import { AdditiveBlending, InstancedBufferAttribute, InstancedBufferGeometry, PlaneGeometry, Vector3, type PerspectiveCamera } from "three";
import { Mesh, MeshBasicNodeMaterial } from "three/webgpu";
import {
  abs,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  dot,
  exp,
  float,
  Fn,
  fract,
  instancedBufferAttribute,
  max,
  mix,
  positionGeometry,
  select,
  smoothstep,
  step,
  uniform,
  varying,
  vec3,
  vec4,
} from "three/tsl";
import { LAMP_INNER, LAMP_OUTER, type Levels } from "../render/levels";
import { BULBS, FLOOR_Y, RAIL, SLAB } from "./balcony-layout";
import { random } from "./random.ts";
import { hazeColor } from "./sky";
import { weatherOf } from "./weather";

const STREAKS = 1900;
/** Drops that let go of the slab's edge and of the handrail. */
const DRIPS = 46;
/** The box of air around the viewer that holds the rain, metres. */
const SPAN = new Vector3(11, 9, 11);
/** The rain slants a little, away from the house. */
const SLANT = [0.055, 0.035] as const;

export type Rain = { mesh: Mesh; follow: (camera: PerspectiveCamera) => void };

/** Rain as thin streaks, only where the sky is open, and the drips from the edges above. One draw. */
export function buildRain(levels: Levels): Rain {
  const weather = weatherOf(levels);
  const { clock, rain, wet } = weather;
  const quad = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute("position", quad.getAttribute("position"));
  const rnd = random(77);
  const seeds = new InstancedBufferAttribute(
    Float32Array.from({ length: (STREAKS + DRIPS) * 4 }, (_, i) => (i % 4 === 3 ? (i >= STREAKS * 4 ? 2 + rnd() : rnd()) : rnd())),
    4,
  );
  geometry.setAttribute("seed", seeds);
  geometry.instanceCount = STREAKS + DRIPS;

  const centre = uniform(new Vector3());
  const seed = instancedBufferAttribute<"vec4">(seeds, "vec4");
  const span = vec3(SPAN);

  /** Call it inside a Fn: it makes variables. */
  const placed = () => {
    // A streak keeps its place in the air while the box moves with the viewer: it wraps around at the sides.
    const speed = seed.w.mul(2.2).add(6.8);
    const fallen = clock.mul(speed);
    const free = vec3(
      seed.x.mul(span.x).add(fallen.mul(SLANT[0])),
      seed.y.mul(span.y).sub(fallen),
      seed.z.mul(span.z).add(fallen.mul(SLANT[1])),
    );
    const streak = fract(free.sub(centre).div(span).add(0.5)).sub(0.5).mul(span).add(centre).toVar();
    const roofed = step(SLAB.x0, streak.x).mul(step(streak.x, SLAB.x1)).mul(step(streak.z, SLAB.edge + 0.05)).mul(step(streak.y, SLAB.y1));
    const behind = step(streak.z, 0.35);
    // Fewer streaks when it rains less: each has its own turn to go.
    const falls = step(fract(seed.w.mul(13.7)), rain.mul(1.05)).mul(float(1).sub(max(roofed, behind)));

    // A drip hangs on the edge, lets go and falls faster and faster.
    const turn = fract(clock.div(seed.y.mul(2.6).add(1.5)).add(seed.z));
    const isRail = step(0.72, fract(seed.w.mul(7.3)));
    const from = mix(vec3(mix(SLAB.x0, SLAB.x1, seed.x), SLAB.y0 - 0.004, SLAB.edge), vec3(mix(RAIL.x0, RAIL.x1, seed.x), RAIL.y - 0.02, RAIL.z + 0.03), isRail);
    const since = max(turn.sub(0.3), 0).div(0.7).mul(1.15);
    const drop = since.mul(since).mul(4.9);
    const drip = from.sub(vec3(0, drop, 0));
    // They stop some time after the rain. The floor never dries to 0, so the last of its wetness counts for nothing.
    const drips = step(seed.x, smoothstep(0.45, 1, wet).mul(1.2));

    const isDrip = step(1.5, seed.w);
    const at = mix(streak, drip, isDrip);
    // Metres it falls while the eye holds one picture, and its width.
    const long = mix(float(0.15).add(seed.w.mul(0.05)), float(0.006).add(since.mul(0.075)), isDrip);
    const wide = mix(float(0.0019), 0.0024, isDrip);
    const shown = mix(falls, drips, isDrip).mul(step(0.01, levels.night));
    return { at, long, wide, shown, isDrip };
  };

  const m = new MeshBasicNodeMaterial();
  m.name = "Rain";
  const across = varying(positionGeometry.xy);
  const light = varying(vec3(0));

  m.vertexNode = Fn(() => {
    const { at, long, wide, shown, isDrip } = placed();
    const eye = at.sub(cameraPosition).toVar();
    const distance = max(eye.length(), 0.05).toVar();
    const fall = vec3(SLANT[0], -1, SLANT[1]).normalize();
    const side = eye.cross(fall).normalize();
    // Never thinner than about a pixel; the light goes down by as much, so far rain stays a faint veil.
    const drawn = max(wide, distance.mul(0.00115)).toVar();
    const corner = at.add(side.mul(positionGeometry.x.mul(drawn))).add(fall.mul(positionGeometry.y.mul(long))).toVar();

    // What a streak shows: the glow of the sky behind it, the string lights near it, the drone's lamp when it passes.
    const sky = hazeColor(levels, eye.div(distance).add(vec3(0, 0.25, 0)).normalize()).mul(1.7);
    const along = max(at.x.sub(BULBS.x0).negate(), at.x.sub(BULBS.x0 + BULBS.step * (BULBS.count - 1))).max(0);
    const toBulbs = vec3(along, at.y.sub(BULBS.y - 0.1), at.z.sub(BULBS.z));
    const bulbs = vec3(1, 0.6, 0.28).mul(0.17).div(dot(toBulbs, toBulbs).add(0.3));
    const toLamp = at.sub(levels.lampPosition).toVar();
    const d = max(toLamp.length(), 0.05).toVar();
    const cone = smoothstep(Math.cos(LAMP_OUTER), Math.cos(LAMP_INNER), dot(toLamp.div(d), levels.lampDirection));
    const lamp = levels.lampColor.mul(cone.mul(levels.lampPower).div(d.mul(d).add(0.35))).mul(0.95);
    const near = smoothstep(0.8, 2.2, distance).mul(exp(distance.mul(-0.09)));
    // A drip that falls close before the eye would be a thick bar.
    const fade = shown.mul(wide.div(drawn)).mul(mix(near, smoothstep(0.7, 1.6, distance).mul(1.5), isDrip)).mul(levels.night);
    light.assign(sky.add(bulbs).add(lamp).mul(fade).mul(1.5));
    return select(fade.greaterThan(0.002), cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(corner, 1)), vec4(0, 0, 2, 1));
  })();
  m.fragmentNode = Fn(() => {
    const shape = smoothstep(0.5, 0.05, abs(across.x)).mul(smoothstep(0.5, 0.12, abs(across.y)));
    return vec4(light.mul(shape), 1);
  })();
  m.transparent = true;
  m.blending = AdditiveBlending;
  m.depthWrite = false;

  const mesh = new Mesh(geometry, m);
  mesh.name = "Rain";
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  const look = new Vector3();
  return {
    mesh,
    follow: (camera) => {
      camera.getWorldDirection(look);
      centre.value.copy(camera.position).addScaledVector(look, 3.6);
      // From inside the room all of it has to fall beyond the window.
      centre.value.z = Math.max(centre.value.z, SPAN.z / 2 + 0.4);
      // Drops that stand still in the air look broken, so calm rain shows only in the sky and on what is wet.
      mesh.visible = !weather.calm && levels.night.value > 0.01 && centre.value.y > FLOOR_Y - 60;
    },
  };
}
