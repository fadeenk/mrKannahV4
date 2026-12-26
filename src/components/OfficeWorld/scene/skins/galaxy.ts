import { atan, cos, cross, dot, exp, float, Fn, max, mix, mx_fractal_noise_float, mx_noise_float, refract, sin, smoothstep, step, vec2, vec3 } from "three/tsl";
import { chance, gloss, type F, type MakeSkin, type V2, type V3 } from "./body";

/** The slow turn of the whole galaxy, rad/s. */
const TURN = 0.05;
/** How tightly the two arms are wound. */
const WOUND = 3.3;
/** Half the length of the drone, millimetres. */
const REACH = 72;
/** The disc lies between flat and turned to the eye: the share of flat. */
const FLAT = 0.6;
/** The core comes to the side where the eye is, out from under the canopy: across, up and along, millimetres. */
const CORE = [24, 5, 42] as const;
/** Less far to the nose, where the headlight outshines it. */
const TO_NOSE = 0.35;
/** The layers of stars: how deep under the gloss, the size of their grid, the share of cells with a star, their light. */
const LAYERS = [
  [1.5, 3.1, 0.36, 1.1],
  [7, 4.4, 0.42, 1.7],
  [16, 7.5, 0.5, 3],
] as const;

const turned = (p: V2, angle: F): V2 => vec2(p.x.mul(cos(angle)).sub(p.y.mul(sin(angle))), p.x.mul(sin(angle)).add(p.y.mul(cos(angle))));

/** One star or none in each cell. A star is never smaller than a pixel: its light spreads instead. */
const stars = Fn(([p, share, pixel, time]: [V2, F, F, F]): V3 => {
  const cell = p.floor().toVar();
  const a = chance(cell).toVar();
  const b = chance(cell.add(71));
  const c = chance(cell.add(133)).toVar();
  const middle = vec2(b, c).mul(0.56).add(0.22);
  const least = mix(float(0.028), float(0.075), c.pow(5)).toVar();
  const size = max(least, pixel.mul(0.75)).toVar();
  const r = p.fract().sub(middle).length().div(size);
  const light = exp(r.mul(r).mul(-1.6)).mul(least.div(size).pow(1.4)).mul(step(a, share));
  const breath = sin(time.mul(b.mul(0.9).add(0.35)).add(c.mul(40))).mul(0.22).add(0.78);
  const tint = mix(vec3(0.55, 0.72, 1), vec3(1, 0.78, 0.55), smoothstep(0.35, 0.75, b));
  return vec3(tint.mul(light).mul(breath).mul(c.mul(c).mul(1.6).add(0.35)));
});

/** Deep space under a glossy shell: two arms and their dust turn slowly, with stars at three depths. */
const galaxy: MakeSkin = ({ surfaces, levels, body, clock }) => {
  const { at, normal, eye, viewer, facing, open, pixel } = body;
  // Half of the bend of real glass: the arms stay whole behind the round of the shell.
  const inward = eye.add(refract(eye, normal, 1 / 1.3)).normalize();
  const angle = clock.mul(TURN);

  const space = Fn(() => {
    const faces = viewer.add(vec3(0, FLAT, 0)).normalize().toVar();
    const across = vec3(1, 0, 0).sub(faces.mul(faces.x)).normalize().toVar();
    const along = cross(across, faces).toVar();
    const core = vec3(viewer.x.mul(CORE[0]), CORE[1], max(viewer.z, viewer.z.mul(TO_NOSE)).mul(CORE[2]));
    const from = at.sub(core).toVar();
    const high = dot(from, faces).toVar();
    const steep = max(dot(inward, faces).negate(), 0.42).toVar();
    // Where the way of the eye meets the disc, or a plane that lies this deep under it.
    const under = (deep: number): V2 => {
      const p = from.add(inward.mul(high.add(deep).div(steep)));
      return turned(vec2(dot(p, across), dot(p, along)), angle);
    };
    const p = under(3).toVar();
    const q = under(9).toVar();
    const r = p.length().div(REACH).toVar();
    const cloud = mx_fractal_noise_float(vec3(p.mul(0.052), clock.mul(0.012)), 3).toVar();
    const wisps = mx_fractal_noise_float(vec3(q.mul(0.1), clock.mul(0.016).add(4)), 3).toVar();
    const spin = atan(p.y, p.x).add(r.add(0.05).log().mul(WOUND)).add(cloud.mul(0.4)).mul(2).toVar();
    const arm = cos(spin).mul(0.5).add(0.5).toVar();
    const bright = arm.max(0).pow(2.6).mul(cloud.mul(1.2).add(0.85).max(0.05)).toVar();
    // The dust lies along the inner edge of each arm.
    const lane = smoothstep(0.35, 0.95, cos(spin.sub(1.35)).mul(0.5).add(0.5).add(wisps.mul(0.55)));
    const outward = smoothstep(0.3, 1.02, r).toVar();

    const blue = mix(vec3(0.3, 0.24, 1), vec3(0.03, 0.13, 1), outward);
    const pink = vec3(1, 0.04, 0.32);
    const knots = smoothstep(0.12, 0.55, wisps).mul(arm);
    const seen = vec3(0.003, 0.002, 0.016).toVar();
    seen.addAssign(blue.mul(bright).mul(0.6));
    seen.addAssign(vec3(0.32, 0.02, 0.7).mul(smoothstep(0, 0.8, cloud)).mul(0.16));
    seen.addAssign(pink.mul(knots).mul(0.5));
    // Near the core the arms are warm.
    seen.addAssign(vec3(1, 0.34, 0.1).mul(exp(r.mul(r).mul(-22))).mul(bright.add(0.12)).mul(0.62));
    seen.mulAssign(mix(vec3(1), vec3(0.16, 0.07, 0.09), lane.mul(0.92)));
    seen.addAssign(vec3(1, 0.5, 0.2).mul(exp(r.mul(r).mul(-240))).mul(0.8));

    for (const [deep, grid, share, light] of LAYERS) {
      const cell = under(deep).add(deep * 37).div(grid);
      seen.addAssign(stars(cell, float(share), pixel.div(grid), clock).mul(light));
    }
    return seen;
  })();

  const haze = mx_noise_float(at.mul(0.04)).mul(0.3).add(0.7);
  const rim = facing.oneMinus().pow(3).mul(vec3(0.1, 0.09, 0.8)).mul(haze).mul(0.4);

  const m = surfaces.live();
  m.color.setRGB(0.006, 0.005, 0.016);
  m.roughness = 0.4;
  m.clearcoat = 1;
  m.clearcoatRoughness = 0.03;
  m.emissiveNode = space.add(rim).mul(open.mul(0.55).add(0.45)).add(gloss(facing, levels.night));
  return m;
};

export default galaxy;
