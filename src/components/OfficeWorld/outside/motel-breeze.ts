import type { Node } from "three/webgpu";
import { abs, atan, clamp, dot, float, floor, Fn, fract, max, min, mix, sin, smoothstep, step, vec2, vec3, vec4 } from "three/tsl";
import { BLOCK } from "./motel-writer.ts";
import { hash2 } from "./rooms";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

const DEEP = 0.1;
const WALL = 0.6;
const WALL_TONE = vec3(0.2, 0.36, 0.35);
const RING = 0.046;
const RIM = 0.042;
const SOLID_SHARE = 0.42;

const body = (p: V2): F => {
  const f = abs(fract(p).sub(0.5));
  const ring = abs(f.sub(0.5).length().sub(0.5)).sub(RING);
  const rim = float(0.5 - RIM).sub(max(f.x, f.y));
  return min(ring, rim);
};

export const farBlocks = (wide: F): F => smoothstep(0.11, 0.27, wide);
const farHoles = (wide: F): F => smoothstep(0.05, 0.16, wide);

export const frontShare = (p: V2, wide: F): F => {
  const edge = max(wide.mul(0.55), 0.004);
  return mix(smoothstep(edge, edge.negate(), body(p)), SOLID_SHARE, farBlocks(wide));
};

export type BreezeLight = {
  air: V3;
  beam: V3;
  toward: V3;
  behind: F;
  glow: V3;
};

export const inHoles = (at: V2, ray: V3, n: V3, wide: F, albedo: V3, seed: F, light: BreezeLight): Node<"vec4"> =>
  Fn(() => {
    const along = vec3(n.z, 0, n.x.negate()).toVar();
    const flat = (d: V3, sign: number): V2 => vec2(dot(d, along), d.y).div(max(dot(d, n).mul(sign), 0.06).mul(BLOCK));
    const go = flat(ray, -1).toVar();
    const speed = max(go.length(), 1e-3).toVar();
    const deep = float(0).toVar();
    for (let i = 0; i < 7; i++) deep.addAssign(max(body(at.add(go.mul(deep))), 0.004).div(speed));
    const q = at.add(go.mul(min(deep, DEEP))).toVar();
    const near = body(q).toVar();
    const e = 0.012;
    const out = vec2(body(q.add(vec2(e, 0))).sub(near), body(q.add(vec2(0, e))).sub(near)).toVar();
    const side = along.mul(out.x).add(vec3(0, out.y, 0)).add(n.mul(1e-4)).normalize().toVar();
    const onSide = step(deep, DEEP).toVar();
    const share = clamp(deep.div(DEEP), 0, 1).toVar();

    const back = flat(light.toward, 1).toVar();
    const free = float(1).toVar();
    for (const t of [0.3, 0.65, 1]) free.mulAssign(smoothstep(-0.02, 0.03, body(q.add(back.mul(min(deep, DEEP).mul(t))))));
    const lit = light.beam.mul(max(dot(side, light.toward), 0)).mul(free);
    const shade = light.air.mul(mix(0.85, 0.3, share)).mul(side.y.mul(0.22).add(0.88));
    const throughLight = light.glow.mul(light.behind).mul(share.mul(0.6).add(0.12));
    const wall = albedo.mul(lit.add(shade).add(throughLight));

    const landing = at.y.div(9).add(seed).toVar();
    const lamp = vec2(fract(at.x.div(6.5)).sub(0.5).mul(2.1), fract(at.y.div(9)).sub(0.7).mul(2.2));
    const bright = float(0.5).add(float(1.15).div(dot(lamp, lamp).mul(9).add(1))).mul(hash2(vec2(floor(landing), 5)).mul(0.25).add(0.82));
    const steps = smoothstep(0.03, 0, abs(fract(at.x.mul(0.11).add(at.y.div(9))).sub(0.5)).sub(0.05)).mul(0.45).oneMinus();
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

const TILE = 0.0245;

export const mosaic = (metres: V2, tone: V3, seed: F, wide: F): V3 =>
  Fn(() => {
    const p = metres.div(TILE).toVar();
    const w = wide.div(TILE).toVar();
    const cell = floor(p).toVar();
    const f = abs(fract(p).sub(0.5)).toVar();
    const tile = smoothstep(0.455, 0.42, max(f.x, f.y)).toVar();
    const h = hash2(cell.add(floor(seed.mul(90)))).toVar();
    const own = mix(tone.mul(0.55), tone.mul(1.5).add(vec3(0.04, 0.09, 0.09)), h).toVar();
    own.assign(mix(own, vec3(0.62, 0.78, 0.74), step(0.89, fract(h.mul(31.7)))));
    own.assign(mix(own, vec3(0.75, 0.5, 0.16), step(0.955, fract(h.mul(57.3)))));
    const cloudy = sin(p.x.mul(0.06).add(seed.mul(17))).mul(sin(p.y.mul(0.05).add(seed.mul(9)))).mul(0.14).add(1);
    const close = mix(vec3(0.6, 0.59, 0.55), own, tile);
    const mean = tone.mul(0.86).add(vec3(0.1, 0.12, 0.1));
    return mix(close, mean, smoothstep(0.22, 0.6, w)).mul(cloudy);
  })();

const scene = (p: V2, soft: F): V3 =>
  Fn(() => {
    const inside = (d: F): F => smoothstep(soft, soft.negate(), d);
    const color = mix(vec3(0.05, 0.3, 0.33), vec3(0.52, 0.72, 0.62), smoothstep(0.6, 4.4, p.y.add(sin(p.x.mul(1.7)).mul(0.12)))).toVar();

    const sun = p.sub(vec2(4.55, 2.55)).toVar();
    const far = sun.length().toVar();
    const turn = fract(atan(sun.y, sun.x).div(Math.PI * 2).mul(18)).toVar();
    const which = step(0.5, fract(floor(atan(sun.y, sun.x).div(Math.PI * 2).mul(18)).mul(0.5))).toVar();
    const reach = mix(1.55, 2.25, which);
    const ray = abs(turn.sub(0.5)).sub(reach.sub(far).div(reach.sub(0.9)).mul(0.44)).mul(far).mul(0.35);
    color.assign(mix(color, mix(vec3(0.72, 0.2, 0.09), vec3(0.8, 0.5, 0.12), which), inside(ray).mul(step(1.02, far)).mul(step(far, reach))));
    color.assign(mix(color, vec3(0.86, 0.56, 0.14), inside(far.sub(0.84))));
    color.assign(mix(color, vec3(0.8, 0.3, 0.12), inside(abs(far.sub(0.62)).sub(0.05))));
    color.assign(mix(color, vec3(0.84, 0.76, 0.52), inside(far.sub(0.36))));

    for (const [x, y, size] of [[1.0, 3.75, 0.34], [2.85, 3.45, 0.24], [6.35, 3.95, 0.2], [0.42, 2.6, 0.17]] as const) {
      const d = abs(p.sub(vec2(x, y))).div(size);
      color.assign(mix(color, vec3(0.84, 0.82, 0.7), inside(d.x.max(1e-4).sqrt().add(d.y.max(1e-4).sqrt()).sub(1).mul(size).mul(0.4))));
    }

    const dune = (height: F, tone: V3): void => {
      color.assign(mix(color, tone, inside(p.y.sub(height))));
    };
    dune(sin(p.x.mul(0.95).add(0.4)).mul(0.36).add(1.32), vec3(0.62, 0.24, 0.12));
    dune(sin(p.x.mul(1.15).add(2.5)).mul(0.28).add(1.0), vec3(0.78, 0.52, 0.24));

    const bend = p.y.sub(0.7).mul(0.28).pow2().mul(0.9).add(1.45);
    const trunk = abs(p.x.sub(bend)).sub(float(0.105).sub(p.y.mul(0.014))).toVar();
    color.assign(mix(color, mix(vec3(0.24, 0.13, 0.07), vec3(0.5, 0.32, 0.16), step(0.5, fract(p.y.mul(5)))), inside(trunk).mul(step(p.y, 2.9)).mul(step(0.6, p.y))));
    const crown = p.sub(vec2(1.83, 2.86)).toVar();
    const lean = crown.y.add(crown.x.mul(crown.x).mul(0.42)).toVar();
    const spread = vec2(crown.x, lean).toVar();
    const leaf = abs(fract(atan(spread.y, spread.x).div(Math.PI * 2).mul(9).add(0.25)).sub(0.5)).sub(0.36).add(spread.length().mul(0.3)).mul(spread.length()).mul(0.5);
    color.assign(mix(color, vec3(0.03, 0.2, 0.12), inside(leaf).mul(step(spread.length(), 1.12))));

    dune(abs(fract(p.x.mul(0.74).add(0.2)).sub(0.5)).mul(0.5).add(0.5), vec3(0.8, 0.82, 0.74));
    dune(abs(fract(p.x.mul(0.74).add(0.2)).sub(0.5)).mul(0.5).add(0.42), vec3(0.03, 0.34, 0.4));
    dune(abs(fract(p.x.mul(0.74).add(0.7)).sub(0.5)).mul(0.5).add(0.1), vec3(0.02, 0.17, 0.27));
    return color;
  })();

export const mural = (metres: V2, wide: F): V3 =>
  Fn(() => {
    const p = metres.div(TILE).toVar();
    const w = wide.div(TILE).toVar();
    const cell = floor(p).toVar();
    const f = abs(fract(p).sub(0.5)).toVar();
    const h = hash2(cell).toVar();
    const single = smoothstep(1.4, 0.5, w).toVar();
    const color = scene(mix(metres, cell.add(0.5).mul(TILE), single), max(wide.mul(0.5), 0.004)).toVar();
    color.mulAssign(mix(1, h.mul(0.75).add(0.62), single));
    color.assign(mix(color, vec3(0.78, 0.6, 0.24), step(0.985, fract(h.mul(57.3))).mul(single)));
    const tile = smoothstep(0.46, 0.42, max(f.x, f.y));
    return mix(color.mul(0.93).add(0.025), mix(vec3(0.5, 0.49, 0.45), color, tile), smoothstep(0.6, 0.22, w));
  })();
