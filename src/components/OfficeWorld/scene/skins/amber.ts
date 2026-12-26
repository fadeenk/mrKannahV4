import { abs, atan, clamp, cos, cross, dot, exp, float, Fn, max, mix, mx_noise_float, normalize, normalWorld, refract, round, sin, smoothstep, step, vec2, vec3 } from "three/tsl";
import { gloss, type F, type MakeSkin, type V2 } from "./body";

/** Weaker than real amber, so that the stars stay readable near the outline. */
const REFRACTION = 1.24;
/** The seven stars, millimetres: middle to the right, up and to the tail, size, and turn in radians. */
const STARS = [
  [0, 6.5, 43.5, 7.2, 0],
  [-25, 2.5, 1, 5.6, 0.22],
  [25, 2.5, 1, 5.6, -0.22],
  [-58.4, 0.8, 57.2, 3.5, 0.3],
  [58.4, 0.8, 57.2, 3.5, -0.3],
  [-58.4, 0.8, -57.2, 3.5, 0.3],
  [58.4, 0.8, -57.2, 3.5, -0.3],
] as const;
const SLICE = (Math.PI * 2) / 5;
/** Notch between two points of a star, as a share of its size. */
const NOTCH = 0.45;
/** A star leans to the eye, but not quite: this is its height against its width. */
const LEANS = 0.82;
/** The eye sees this far into the amber, millimetres. */
const CLEAR = 24;

/** Distance to the outline of a five-pointed star, above 0 inside, and 1 on the lit half of each point. */
const star = Fn(([p, size]: [V2, F]): V2 => {
  const angle = atan(p.x, p.y);
  const from = angle.sub(round(angle.div(SLICE)).mul(SLICE));
  const r = p.length();
  const x = r.mul(cos(from));
  const y = r.mul(sin(from).abs());
  const nx = size.mul(NOTCH * Math.cos(SLICE / 2));
  const ny = size.mul(NOTCH * Math.sin(SLICE / 2));
  const ex = nx.sub(size);
  const far = y.mul(ex).sub(x.sub(size).mul(ny)).div(ex.mul(ex).add(ny.mul(ny)).sqrt());
  return vec2(far, step(from, 0));
});

/** Clear glowing amber with seven red stars inside. */
const amber: MakeSkin = ({ surfaces, levels, body, clock }) => {
  const { at, normal, eye, hollow, facing, open, pixel } = body;
  const inward = refract(eye, normal, 1 / REFRACTION);

  /** The stars: how much of the pixel they cover, and the light on their facets. */
  const stars = Fn(() => {
    const cover = float(0).toVar();
    const light = float(0).toVar();
    const right = normalize(cross(inward, vec3(0, 1, 0))).toVar();
    const up = cross(right, inward).toVar();
    const soft = pixel.mul(0.75).add(0.05);
    for (const [x, y, z, size, turn] of STARS) {
      const to = vec3(x, y, z).sub(at).toVar();
      const deep = dot(to, inward);
      const p = vec2(dot(to, right).negate(), dot(to, up).negate().div(LEANS));
      const turned = vec2(
        p.x.mul(Math.cos(turn)).sub(p.y.mul(Math.sin(turn))),
        p.x.mul(Math.sin(turn)).add(p.y.mul(Math.cos(turn))),
      );
      const seen = star(turned, float(size)).toVar();
      const here = smoothstep(soft.negate(), soft, seen.x).mul(step(-2, deep)).mul(step(deep, CLEAR));
      light.assign(mix(light, mix(float(0.36), float(1), seen.y).mul(smoothstep(-0.2, 0.5, seen.x).mul(0.4).add(0.6)), here));
      cover.assign(max(cover, here));
    }
    return vec2(cover, light);
  })();

  /** Clouds of light at two depths, which drift, and a few bubbles. */
  const inside = Fn(() => {
    const drift = vec3(clock.mul(0.035), clock.mul(-0.05), clock.mul(0.028));
    const near = mx_noise_float(at.add(inward.mul(6)).mul(0.062).add(drift));
    const deep = mx_noise_float(at.add(inward.mul(17)).mul(0.036).sub(drift.mul(0.7)).add(9));
    return vec2(near, deep);
  })();

  const thick = clamp(abs(at.y).mul(2).div(max(abs(inward.y), 0.42)), 1, 24);
  const kept = exp(thick.mul(-1).mul(vec3(0.012, 0.085, 0.6)));
  const through = kept.mul(vec3(1, 0.54, 0.002));
  const clouds = smoothstep(-0.35, 0.75, inside.x.add(inside.y.mul(0.8))).mul(1.3).add(0.18);
  const rim = facing.oneMinus().pow(2.6);
  // Light gathers in the lower half of a clear body.
  const gathered = smoothstep(0.9, -0.7, normalWorld.y).mul(0.55).add(0.62);
  const glow = through.mul(clouds).mul(gathered).mul(open.mul(0.5).add(0.5));
  const outline = vec3(1, 0.45, 0.006).mul(rim).mul(0.6);
  const red = mix(vec3(0.012, 0, 0), vec3(0.62, 0.0012, 0.0008), stars.y);

  const m = surfaces.live();
  m.roughnessNode = mix(float(0.12), float(0.5), hollow);
  // The white of a bright wall in the gloss would wash the amber out.
  m.specularIntensity = 0.35;
  m.clearcoat = 0.55;
  m.clearcoatRoughnessNode = mix(float(0.03), float(0.5), hollow);
  m.colorNode = mix(vec3(0.42, 0.085, 0.001), vec3(0.2, 0.001, 0.001), stars.x).mul(levels.night.mul(-0.55).add(1));
  const burns = levels.night.mul(-0.2).add(0.82);
  m.emissiveNode = mix(glow, red, stars.x).add(outline.mul(stars.x.mul(-0.6).add(1))).mul(burns).add(gloss(facing, levels.night).mul(vec3(1, 0.62, 0.3)).mul(0.6).mul(stars.x.mul(-0.75).add(1)));
  return m;
};

export default amber;
