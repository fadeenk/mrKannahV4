import type { Node } from "three/webgpu";
import { abs, atan, clamp, dot, float, floor, Fn, fract, max, min, mix, sin, smoothstep, step, vec2, vec3, vec4 } from "three/tsl";
import { BLOCK } from "./motel-writer.ts";
import { hash2 } from "./rooms";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

/**
 * Walls of pierced blocks, drawn without geometry: the view ray goes on through the holes of the flat wall and lands on
 * the side of a hole, or leaves at the back. Four blocks make a ring, and one makes a star with four points.
 */

/** Metres from the front of a block to its back. */
const DEEP = 0.1;
/** From the front of the blocks to the painted wall behind them, metres, and its colour. */
const WALL = 0.6;
const WALL_TONE = vec3(0.2, 0.36, 0.35);
/** Half the thickness of the rings and of the rim, in blocks. */
const RING = 0.046;
const RIM = 0.042;
/** Share of a block that is solid. */
const SOLID = 0.42;

/** Distance to the block's body, in blocks: below zero inside it. */
const body = (p: V2): F => {
  const f = abs(fract(p).sub(0.5));
  const ring = abs(f.sub(0.5).length().sub(0.5)).sub(RING);
  const rim = float(0.5 - RIM).sub(max(f.x, f.y));
  return min(ring, rim);
};

/** 1 where blocks are smaller than four pixels, `wide` blocks across, and only their mean shows. */
export const farBlocks = (wide: F): F => smoothstep(0.11, 0.27, wide);
/** The sides of a hole are thinner than its rim and go first. */
const farHoles = (wide: F): F => smoothstep(0.05, 0.16, wide);

/** Share of a pixel that the front of the blocks covers. */
export const frontShare = (p: V2, wide: F): F => {
  const edge = max(wide.mul(0.55), 0.004);
  return mix(smoothstep(edge, edge.negate(), body(p)), SOLID, farBlocks(wide));
};

export type BreezeLight = {
  /** What the open air sends into a hole, and the sun and moon where they reach the wall. */
  air: V3;
  beam: V3;
  /** Toward the light of the beam. */
  toward: V3;
  /** What shines behind the wall, 0 to 1, and its colour. */
  behind: F;
  glow: V3;
};

/**
 * What one sees in the holes: its colour, and as w the share of the pixel that lands on the side of a hole, for a wall
 * that has nothing behind it. `at` counts blocks, `ray` is the view, `n` the normal of the wall.
 */
export const inHoles = (at: V2, ray: V3, n: V3, wide: F, albedo: V3, seed: F, light: BreezeLight): Node<"vec4"> =>
  Fn(() => {
    const along = vec3(n.z, 0, n.x.negate()).toVar();
    /** A direction as blocks passed per metre of depth. */
    const flat = (d: V3, sign: number): V2 => vec2(dot(d, along), d.y).div(max(dot(d, n).mul(sign), 0.06).mul(BLOCK));
    const go = flat(ray, -1).toVar();
    const speed = max(go.length(), 1e-3).toVar();
    const deep = float(0).toVar();
    // The way to the nearest edge can be walked without a test.
    for (let i = 0; i < 7; i++) deep.addAssign(max(body(at.add(go.mul(deep))), 0.004).div(speed));
    const q = at.add(go.mul(min(deep, DEEP))).toVar();
    const near = body(q).toVar();
    const e = 0.012;
    const out = vec2(body(q.add(vec2(e, 0))).sub(near), body(q.add(vec2(0, e))).sub(near)).toVar();
    const side = along.mul(out.x).add(vec3(0, out.y, 0)).add(n.mul(1e-4)).normalize().toVar();
    const onSide = step(deep, DEEP).toVar();
    const share = clamp(deep.div(DEEP), 0, 1).toVar();

    // The beam reaches the side of a hole when its way out to the front is free.
    const back = flat(light.toward, 1).toVar();
    const free = float(1).toVar();
    for (const t of [0.3, 0.65, 1]) free.mulAssign(smoothstep(-0.02, 0.03, body(q.add(back.mul(min(deep, DEEP).mul(t))))));
    const lit = light.beam.mul(max(dot(side, light.toward), 0)).mul(free);
    const shade = light.air.mul(mix(0.85, 0.3, share)).mul(side.y.mul(0.22).add(0.88));
    const throughLight = light.glow.mul(light.behind).mul(share.mul(0.6).add(0.12));
    const wall = albedo.mul(lit.add(shade).add(throughLight));

    // Behind the blocks: a shaded space, with a lamp at each landing when it is lit.
    const landing = at.y.div(9).add(seed).toVar();
    const lamp = vec2(fract(at.x.div(6.5)).sub(0.5).mul(2.1), fract(at.y.div(9)).sub(0.7).mul(2.2));
    const bright = float(0.5).add(float(1.15).div(dot(lamp, lamp).mul(9).add(1))).mul(hash2(vec2(floor(landing), 5)).mul(0.25).add(0.82));
    // The steps of the stairs cross the light.
    const steps = smoothstep(0.03, 0, abs(fract(at.x.mul(0.11).add(at.y.div(9))).sub(0.5)).sub(0.05)).mul(0.45).oneMinus();
    // The sun draws the pattern of the blocks on the wall behind them.
    const hit = at.add(go.mul(WALL)).toVar();
    const spot = float(1).toVar();
    for (const t of [WALL, WALL - DEEP]) spot.mulAssign(smoothstep(-0.03, 0.04, body(hit.add(back.mul(t)))));
    const beam = light.beam.mul(max(dot(n, light.toward), 0)).mul(WALL_TONE).toVar();
    const dim = light.air.mul(WALL_TONE).mul(0.5).add(light.glow.mul(light.behind).mul(bright).mul(steps)).toVar();
    const open = dim.add(beam.mul(spot));
    const shown = mix(open, wall, onSide);
    const mean = albedo.mul(light.air.mul(0.5).add(light.beam.mul(0.12)).add(light.glow.mul(light.behind).mul(0.35))).mul(0.55).add(dim.add(beam.mul(0.3)).mul(0.45));
    const far = farHoles(wide).toVar();
    return vec4(mix(shown, mean, far), max(onSide, far));
  })();

/** Edge of one glass tile with its joint, metres. */
const TILE = 0.0245;

/** Small glass tiles in their grout, in the colours around `tone`. */
export const mosaic = (metres: V2, tone: V3, seed: F, wide: F): V3 =>
  Fn(() => {
    const p = metres.div(TILE).toVar();
    const w = wide.div(TILE).toVar();
    const cell = floor(p).toVar();
    const f = abs(fract(p).sub(0.5)).toVar();
    const tile = smoothstep(0.455, 0.42, max(f.x, f.y)).toVar();
    const h = hash2(cell.add(floor(seed.mul(90)))).toVar();
    const own = mix(tone.mul(0.55), tone.mul(1.5).add(vec3(0.04, 0.09, 0.09)), h).toVar();
    // One tile in nine is pale, one in twenty is gold.
    own.assign(mix(own, vec3(0.62, 0.78, 0.74), step(0.89, fract(h.mul(31.7)))));
    own.assign(mix(own, vec3(0.75, 0.5, 0.16), step(0.955, fract(h.mul(57.3)))));
    const cloudy = sin(p.x.mul(0.06).add(seed.mul(17))).mul(sin(p.y.mul(0.05).add(seed.mul(9)))).mul(0.14).add(1);
    const close = mix(vec3(0.6, 0.59, 0.55), own, tile);
    const mean = tone.mul(0.86).add(vec3(0.1, 0.12, 0.1));
    return mix(close, mean, smoothstep(0.22, 0.6, w)).mul(cloudy);
  })();

/** The picture on the end of the side wing, metres from its lower left corner: a sun over dunes and water, and a palm. */
const scene = (p: V2, soft: F): V3 =>
  Fn(() => {
    /** 1 where a distance is below zero. */
    const inside = (d: F): F => smoothstep(soft, soft.negate(), d);
    const color = mix(vec3(0.05, 0.3, 0.33), vec3(0.52, 0.72, 0.62), smoothstep(0.6, 4.4, p.y.add(sin(p.x.mul(1.7)).mul(0.12)))).toVar();

    const sun = p.sub(vec2(4.55, 2.55)).toVar();
    const far = sun.length().toVar();
    const turn = fract(atan(sun.y, sun.x).div(Math.PI * 2).mul(18)).toVar();
    const which = step(0.5, fract(floor(atan(sun.y, sun.x).div(Math.PI * 2).mul(18)).mul(0.5))).toVar();
    // Rays that end in points, long and short in turn.
    const reach = mix(1.55, 2.25, which);
    const ray = abs(turn.sub(0.5)).sub(reach.sub(far).div(reach.sub(0.9)).mul(0.44)).mul(far).mul(0.35);
    color.assign(mix(color, mix(vec3(0.72, 0.2, 0.09), vec3(0.8, 0.5, 0.12), which), inside(ray).mul(step(1.02, far)).mul(step(far, reach))));
    color.assign(mix(color, vec3(0.86, 0.56, 0.14), inside(far.sub(0.84))));
    color.assign(mix(color, vec3(0.8, 0.3, 0.12), inside(abs(far.sub(0.62)).sub(0.05))));
    color.assign(mix(color, vec3(0.84, 0.76, 0.52), inside(far.sub(0.36))));

    // Four-pointed stars.
    for (const [x, y, size] of [[1.0, 3.75, 0.34], [2.85, 3.45, 0.24], [6.35, 3.95, 0.2], [0.42, 2.6, 0.17]] as const) {
      const d = abs(p.sub(vec2(x, y))).div(size);
      color.assign(mix(color, vec3(0.84, 0.82, 0.7), inside(d.x.max(1e-4).sqrt().add(d.y.max(1e-4).sqrt()).sub(1).mul(size).mul(0.4))));
    }

    const dune = (height: F, tone: V3): void => {
      color.assign(mix(color, tone, inside(p.y.sub(height))));
    };
    dune(sin(p.x.mul(0.95).add(0.4)).mul(0.36).add(1.32), vec3(0.62, 0.24, 0.12));
    dune(sin(p.x.mul(1.15).add(2.5)).mul(0.28).add(1.0), vec3(0.78, 0.52, 0.24));

    // The palm: a trunk of rings that leans, and seven leaves.
    const bend = p.y.sub(0.7).mul(0.28).pow2().mul(0.9).add(1.45);
    const trunk = abs(p.x.sub(bend)).sub(float(0.105).sub(p.y.mul(0.014))).toVar();
    color.assign(mix(color, mix(vec3(0.24, 0.13, 0.07), vec3(0.5, 0.32, 0.16), step(0.5, fract(p.y.mul(5)))), inside(trunk).mul(step(p.y, 2.9)).mul(step(0.6, p.y))));
    const crown = p.sub(vec2(1.83, 2.86)).toVar();
    const lean = crown.y.add(crown.x.mul(crown.x).mul(0.42)).toVar();
    const spread = vec2(crown.x, lean).toVar();
    const leaf = abs(fract(atan(spread.y, spread.x).div(Math.PI * 2).mul(9).add(0.25)).sub(0.5)).sub(0.36).add(spread.length().mul(0.3)).mul(spread.length()).mul(0.5);
    color.assign(mix(color, vec3(0.03, 0.2, 0.12), inside(leaf).mul(step(spread.length(), 1.12))));

    // Three waves.
    dune(abs(fract(p.x.mul(0.74).add(0.2)).sub(0.5)).mul(0.5).add(0.5), vec3(0.8, 0.82, 0.74));
    dune(abs(fract(p.x.mul(0.74).add(0.2)).sub(0.5)).mul(0.5).add(0.42), vec3(0.03, 0.34, 0.4));
    dune(abs(fract(p.x.mul(0.74).add(0.7)).sub(0.5)).mul(0.5).add(0.1), vec3(0.02, 0.17, 0.27));
    return color;
  })();

/** The same picture laid in glass tiles. */
export const mural = (metres: V2, wide: F): V3 =>
  Fn(() => {
    const p = metres.div(TILE).toVar();
    const w = wide.div(TILE).toVar();
    const cell = floor(p).toVar();
    const f = abs(fract(p).sub(0.5)).toVar();
    const h = hash2(cell).toVar();
    // Each tile has one colour until tiles are smaller than a pixel.
    const single = smoothstep(1.4, 0.5, w).toVar();
    const color = scene(mix(metres, cell.add(0.5).mul(TILE), single), max(wide.mul(0.5), 0.004)).toVar();
    color.mulAssign(mix(1, h.mul(0.75).add(0.62), single));
    color.assign(mix(color, vec3(0.78, 0.6, 0.24), step(0.985, fract(h.mul(57.3))).mul(single)));
    const tile = smoothstep(0.46, 0.42, max(f.x, f.y));
    return mix(color.mul(0.93).add(0.025), mix(vec3(0.5, 0.49, 0.45), color, tile), smoothstep(0.6, 0.22, w));
  })();
