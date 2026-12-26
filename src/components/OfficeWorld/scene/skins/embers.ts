import { dot, exp, float, Fn, If, Loop, max, mix, sin, smoothstep, step, vec2, vec3, vec4 } from "three/tsl";
import { bent, chance, chance3, hills, type F, type MakeSkin, type V3 } from "./body";

/** Size of a plate of rock, millimetres. */
const PLATE = 9.5;
/** How close the hair cracks lie, 1/mm. */
const HAIR = 0.13;

/** The nearest seam between two plates: how far it is, the way to it, and a number of the plate itself. */
const plates = Fn(([p]: [V3]) => {
  const cell = p.floor().toVar();
  const inside = p.fract().toVar();
  const one = vec3(0).toVar();
  const two = vec3(0).toVar();
  const first = float(9).toVar();
  const second = float(9).toVar();
  const own = float(0).toVar();
  Loop(27, ({ i }) => {
    const k = float(i);
    const o = vec3(k.mod(3), k.div(3).floor().mod(3), k.div(9).floor()).sub(1).toVar();
    const seed = chance3(cell.add(o).add(50)).toVar();
    const to = o.add(seed.mul(0.86).add(0.07)).sub(inside).toVar();
    const d = dot(to, to).toVar();
    If(d.lessThan(first), () => {
      second.assign(first);
      two.assign(one);
      first.assign(d);
      one.assign(to);
      own.assign(seed.x);
    }).ElseIf(d.lessThan(second), () => {
      second.assign(d);
      two.assign(to);
    });
  });
  const over = two.sub(one).normalize();
  return vec4(dot(one.add(two).mul(0.5), over), own, 0, 0);
});

/** The colour of glowing rock from a dull red over orange to a yellow white. */
const heatOf = (heat: F): V3 =>
  vec3(smoothstep(0, 1.15, heat).mul(0.95), smoothstep(0.25, 1.75, heat).mul(0.42), smoothstep(1.3, 2.2, heat).mul(0.03));

/** Cracked black rock with fire in its seams, and a few sparks. */
const embers: MakeSkin = ({ surfaces, body, clock }) => {
  const { at, normal, open, pixel } = body;

  const coarse = hills(at.mul(0.42)).toVar();
  const grain = hills(at.mul(1.15)).toVar();
  const wide = hills(at.mul(0.16).add(3)).toVar();

  /** The way through the rock is bent, so that no seam is straight: how far the next one is, and a number of the plate. */
  const seam = Fn(() => {
    const crooked = at.add(wide.xyz.mul(1.15)).add(coarse.xyz.mul(0.3)).div(PLATE);
    const big = plates(crooked).toVar();
    return vec2(big.x.mul(PLATE), big.y);
  })();
  // Hair cracks run where a noise goes through zero.
  const hair = Fn(() => {
    const line = hills(at.mul(HAIR).add(coarse.xyz.mul(0.05)).add(11)).toVar();
    return float(line.w.abs().div(max(line.xyz.length(), 0.35)).div(HAIR));
  })();

  /** Rough stone: its slope, and its height. */
  const stone = Fn(() => {
    const slope = coarse.xyz.mul(0.42 * 0.62).add(grain.xyz.mul(1.15 * 0.24));
    const seen = smoothstep(1.6, 0.5, pixel);
    // Every plate leans its own way.
    const lean = vec3(seam.y.sub(0.5), 0, seam.y.mul(7.3).fract().sub(0.5)).mul(0.42);
    const flat = slope.mul(0.95).add(lean);
    return vec4(flat.sub(normal.mul(dot(flat, normal))).mul(seen), coarse.w.mul(0.62).add(grain.w.mul(0.24)));
  })();

  // The fire breathes: warm places wander slowly under the rock.
  const breath = hills(at.mul(0.03).add(vec3(0, clock.mul(0.13), clock.mul(-0.1)))).w.mul(0.95);
  const slow = sin(clock.mul(0.75).add(at.z.mul(0.035))).mul(0.12);
  const power = breath.mul(1.7).add(slow).add(0.56).clamp(0.07, 1.45);

  const soft = max(pixel.mul(0.9), 0.16);
  const crack = (far: F, wide: number): F => smoothstep(soft.add(wide), float(wide * 0.2), far);
  const main = crack(seam.x, 0.24);
  const fine = crack(hair, 0.07).mul(smoothstep(0.95, 1.4, power)).mul(0.3);
  const heat = max(main, fine).mul(power.mul(1.02).add(0.13));
  const spill = exp(seam.x.mul(-0.85)).mul(power.mul(power)).mul(0.13);

  /** Sparks drift from the nose to the tail and die there. */
  const sparks = Fn(() => {
    const p = vec2(at.x.div(8.5), at.z.sub(clock.mul(9)).add(sin(at.z.mul(0.09).add(clock.mul(0.6))).mul(1.4)).div(15)).toVar();
    const cell = p.floor().toVar();
    const a = chance(cell).toVar();
    const middle = vec2(chance(cell.add(31)), chance(cell.add(57))).mul(0.6).add(0.2);
    const off = p.fract().sub(middle).mul(vec2(8.5, 15));
    const size = max(pixel.mul(0.8), 0.42);
    const d = vec2(off.x, off.y.mul(0.6)).length().div(size);
    const flicker = sin(clock.mul(2.2).add(a.mul(60))).mul(0.25).add(0.75);
    return exp(d.mul(d).negate()).mul(step(0.6, a)).mul(flicker).mul(float(0.42).div(size)).mul(smoothstep(0.1, 0.6, normal.y));
  })();

  const m = surfaces.live();
  const rock = mix(vec3(0.012, 0.0105, 0.011), vec3(0.05, 0.044, 0.045), stone.w.mul(0.7).add(0.45).clamp(0, 1));
  m.colorNode = rock.mul(mix(float(0.45), float(1.25), seam.y)).mul(main.oneMinus());
  m.roughnessNode = mix(float(0.38), float(0.72), stone.w.mul(0.6).add(0.5).clamp(0, 1));
  m.normalNode = bent(normal, stone.xyz);
  const fire = heatOf(heat.mul(1.3)).mul(1.15).add(vec3(1, 0.075, 0.002).mul(spill).mul(stone.w.mul(0.5).add(0.8)));
  const under = vec3(LEAST, LEAST * 0.92, LEAST * 0.95).mul(open);
  m.emissiveNode = fire.add(vec3(1, 0.34, 0.05).mul(sparks).mul(3.2)).add(under);
  return m;
};

/** The dark rock never sinks into a dark room. */
const LEAST = 0.007;

export default embers;
