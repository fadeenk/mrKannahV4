import type { Texture } from "three";
import type { Node } from "three/webgpu";
import { abs, asin, atan, cos, dot, exp, float, floor, fract, max, min, mix, sin, smoothstep, step, texture, vec2, vec3 } from "three/tsl";
import type { Picture } from "./ball-program.ts";
import { covered, hash2 } from "./rooms";

type F = Node<"float">;
type V3 = Node<"vec3">;

/**
 * One picture of the great ball. `p` is the place on it as a unit vector from the balcony's side: x to the right, y up,
 * z toward the viewer. What one sees above the roofs has its middle at 25 degrees up. `age` is seconds, or 0 to 1 for
 * the moonrise. The answer is linear light, about 0.1 to 0.5 on average.
 */
type Draw = (p: V3, age: F, clouds: Texture) => V3;

const TAU = Math.PI * 2;
/** Soft step whose edge is at least as wide as a pixel. */
const edge = (at: F, soft: number): F => {
  const w = max(at.fwidth(), soft);
  return smoothstep(w.negate(), w, at);
};
const bump = (d: F, w: F | number): F => exp(d.div(w).pow2().negate());
const lonOf = (p: V3): F => atan(p.x, p.z);
const latOf = (p: V3): F => asin(p.y.clamp(-1, 1));
const toward = (lon: F, lat: F): V3 => vec3(sin(lon).mul(cos(lat)), sin(lat), cos(lon).mul(cos(lat)));

/** Drops fall on dark water, and each sends out three rings. */
const rings: Draw = (p, age, clouds) => {
  const swell = texture(clouds, vec2(lonOf(p).mul(0.2).add(age.mul(0.004)), p.y.mul(0.5).sub(age.mul(0.006)))).r;
  const sum = mix(vec3(0.004, 0.008, 0.05), vec3(0.006, 0.045, 0.12), smoothstep(-0.4, 0.95, p.y)).mul(swell.mul(0.9).add(0.45)).toVar();
  for (let i = 0; i < 7; i++) {
    const t = age.div(5.4 + i * 0.6).add(i * 0.391).toVar();
    const a = fract(t).toVar();
    const seed = vec2(floor(t).add(1), i * 7.3 + 1.7);
    const middle = toward(hash2(seed).sub(0.5).mul(2), hash2(seed.yx).mul(1.05).sub(0.05)).toVar();
    const d = p.sub(middle).length().toVar();
    const reach = a.mul(1.05).toVar();
    const w = a.mul(0.022).add(0.032).toVar();
    const waves = bump(d.sub(reach), w).add(bump(d.sub(reach.mul(0.66)), w).mul(0.62)).add(bump(d.sub(reach.mul(0.36)), w).mul(0.36));
    const strength = smoothstep(0, 0.07, a).mul(a.oneMinus().pow(1.5));
    // The far side of a ring is lit more than the near one, as a wave would be.
    const lit = p.y.sub(middle.y).div(max(d, 0.02)).mul(0.3).add(0.85);
    const color = mix(vec3(0.08, 0.6, 0.95), vec3(0.5, 0.2, 1), (i * 0.37) % 1);
    sum.addAssign(color.mul(waves).mul(strength).mul(lit).mul(1.7));
  }
  return sum;
};

/** A great pale moon climbs from behind a dark ridge. */
const moonrise: Draw = (p, age, clouds) => {
  const lon = lonOf(p).toVar();
  const lat = latOf(p).toVar();
  const cell = floor(vec2(lon, lat).mul(8)).toVar();
  const inCell = fract(vec2(lon, lat).mul(8)).sub(vec2(hash2(cell), hash2(cell.add(7))).mul(0.6).add(0.2)).length();
  const stars = bump(inCell, 0.11).mul(step(0.62, hash2(cell.add(3))));
  const middle = toward(age.mul(0.3).sub(0.2), mix(-0.3, 0.62, age.mul(age.negate().add(2)))).toVar();
  const d = p.sub(middle).length().toVar();
  const size = 0.38;
  const disc = edge(float(size).sub(d), 0.008).toVar();
  const seas = texture(clouds, p.sub(middle).xy.mul(0.5).add(vec2(0.31, 0.62))).r;
  const face = vec3(1, 0.83, 0.56).mul(mix(0.3, 1, smoothstep(0.36, 0.6, seas))).mul(d.div(size).pow(4).mul(-0.45).add(1)).mul(0.8);
  const halo = exp(d.sub(size).max(0).mul(-4.6)).mul(vec3(0.16, 0.075, 0.075));
  const sky = mix(vec3(0.07, 0.022, 0.085), vec3(0.004, 0.009, 0.055), smoothstep(-0.05, 0.75, lat)).add(vec3(0.5, 0.56, 0.7).mul(stars).mul(smoothstep(0.1, 0.4, lat)));
  const ridge = texture(clouds, vec2(lon.mul(0.13).add(0.2), 0.37)).r.mul(0.42).sub(0.16);
  const land = edge(ridge.sub(lat), 0.012);
  return mix(mix(sky.add(halo), face, disc), vec3(0.006, 0.005, 0.017), land);
};

/** Four rows of dunes that wander past each other under a low sun. */
const dunes: Draw = (p, age) => {
  const lon = lonOf(p).toVar();
  const lat = latOf(p).toVar();
  const color = mix(vec3(0.72, 0.3, 0.12), vec3(0.42, 0.1, 0.2), smoothstep(0.3, 0.72, lat)).toVar();
  color.assign(mix(color, vec3(0.1, 0.045, 0.26), smoothstep(0.68, 1.3, lat)));
  const toSun = p.sub(toward(float(0.3), age.mul(-0.006).add(0.72))).length().toVar();
  color.addAssign(exp(toSun.sub(0.2).max(0).mul(-5)).mul(vec3(0.3, 0.13, 0.05)));
  color.assign(mix(color, vec3(1.25, 0.86, 0.45), edge(float(0.2).sub(toSun), 0.01)));
  const rows = [
    { base: 0.42, high: 0.085, wide: 2.6, pace: 0.014, lit: [0.62, 0.21, 0.15], dark: [0.28, 0.07, 0.14] },
    { base: 0.24, high: 0.1, wide: 2.1, pace: -0.022, lit: [0.72, 0.28, 0.1], dark: [0.26, 0.06, 0.1] },
    { base: 0.03, high: 0.12, wide: 1.7, pace: 0.034, lit: [0.56, 0.17, 0.08], dark: [0.14, 0.03, 0.09] },
    { base: -0.2, high: 0.11, wide: 1.4, pace: -0.05, lit: [0.27, 0.06, 0.08], dark: [0.05, 0.012, 0.06] },
  ] as const;
  rows.forEach(({ base, high, wide, pace, lit, dark }, i) => {
    const at = lon.add(age.mul(pace)).mul(wide).add(i * 2.3).toVar();
    // Long backs and short, steep fronts.
    const wave = sin(at.add(sin(at).mul(0.45))).add(sin(at.mul(2.3).add(i * 1.7)).mul(0.22));
    const crest = wave.mul(high).add(base).toVar();
    const down = crest.sub(lat).toVar();
    const slope = cos(at.add(sin(at).mul(0.45))).toVar();
    const skin = mix(vec3(...dark), vec3(...lit), smoothstep(-0.35, 0.55, slope.add(down.mul(1.5))));
    const rim = bump(down, 0.022).mul(smoothstep(-0.2, 0.7, slope)).mul(0.35);
    color.assign(mix(color, skin.mul(down.mul(-0.9).add(1.08)).add(vec3(1, 0.5, 0.22).mul(rim)), edge(down, 0.008)));
  });
  return color;
};

/** The whole ball is a striped world. Its bands turn at different speeds. */
const planet: Draw = (p, age, clouds) => {
  const axis = vec3(-0.33, 0.93, 0.16).normalize();
  const side = vec3(0.94, 0.34, 0).normalize();
  const s = dot(p, axis).toVar();
  const round = atan(dot(p, side), dot(p, side.cross(axis))).toVar();
  const speed = sin(s.mul(10)).mul(0.045).add(0.085);
  const turn = round.add(age.mul(speed)).toVar();
  const curls = texture(clouds, vec2(turn.mul(1 / TAU).mul(2), s.mul(0.7))).toVar();
  const band = s.add(curls.r.sub(0.5).mul(0.11)).add(sin(turn.mul(5).add(s.mul(14))).mul(0.012)).toVar();
  const wide = sin(band.mul(11.5).add(0.9)).mul(0.5).add(0.5);
  const thin = sin(band.mul(27).add(2.2)).mul(0.5).add(0.5);
  const color = mix(vec3(0.012, 0.17, 0.27), vec3(0.88, 0.5, 0.21), smoothstep(0.25, 0.72, wide)).toVar();
  color.assign(mix(color, vec3(0.68, 0.11, 0.05), smoothstep(0.55, 0.95, thin).mul(0.8)));
  color.mulAssign(curls.g.mul(0.4).add(0.8));
  // One old storm in the southern stripes.
  const at = vec2(turn.add(1.55).div(TAU).add(0.5).fract().sub(0.5).mul(TAU).mul(0.62), s.sub(0.3)).mul(vec2(3.6, 8)).toVar();
  const eye = at.length().toVar();
  const swirl = sin(eye.mul(7).add(atan(at.y, at.x).mul(2)).sub(age.mul(0.25))).mul(0.12).add(0.88);
  color.assign(mix(color, mix(vec3(0.95, 0.4, 0.2), vec3(0.98, 0.76, 0.52), smoothstep(0.55, 0.95, eye)).mul(swirl).mul(0.8), smoothstep(1.05, 0.9, eye)));
  return color.mul(0.66);
};

/** Clear water rises up the ball, with light that plays in it. */
const water: Draw = (p, age, clouds) => {
  const lon = lonOf(p).toVar();
  const lat = latOf(p).toVar();
  const up = smoothstep(-4, 24, age);
  const wave = sin(lon.mul(4).add(age.mul(0.9))).mul(0.034).add(sin(lon.mul(7.3).sub(age.mul(1.35))).mul(0.018));
  const level = mix(-0.42, 1.02, up).add(wave.mul(up.mul(-0.5).add(1.2))).toVar();
  const deep = level.sub(lat).toVar();
  // Light that a moving surface throws: lines of a grid, bent three times.
  const bent = vec2(lon, lat.mul(1.2)).mul(6.5).toVar();
  for (const [a, b, pace] of [[0.9, 1.1, 0.42], [1.5, 1.3, -0.35], [2.1, 1.9, 0.5]] as const)
    bent.addAssign(vec2(sin(bent.y.mul(a).add(age.mul(pace))), cos(bent.x.mul(b).sub(age.mul(pace * 0.8)))).mul(0.62));
  const light = sin(bent.x).abs().oneMinus().max(0).pow(3).add(sin(bent.y).abs().oneMinus().max(0).pow(3)).mul(texture(clouds, vec2(lon, lat).mul(0.2)).r.add(0.35)).toVar();
  const body = mix(vec3(0.05, 0.5, 0.52), vec3(0.008, 0.06, 0.3), smoothstep(0, 1.05, deep))
    .add(vec3(0.14, 0.62, 0.52).mul(light).mul(exp(deep.max(0).mul(-1.6)).mul(0.8).add(0.12)));
  const top = bump(deep.sub(0.012), 0.026).mul(vec3(0.6, 0.95, 0.9)).mul(0.85);
  const air = mix(vec3(0.03, 0.05, 0.13), vec3(0.012, 0.012, 0.05), smoothstep(0, 0.9, deep.negate()))
    .add(vec3(0.03, 0.2, 0.22).mul(exp(deep.min(0).mul(5))));
  return mix(air, body, edge(deep, 0.01)).add(top);
};

/** A small drone flies the outline of a flower and leaves a line of light behind it. */
const line: Draw = (p, age) => {
  const DRAWN = 17;
  const LEAN = 0.52;
  // Flat coordinates around the middle of what one sees.
  const at = vec2(p.x, p.y.mul(Math.cos(LEAN)).sub(p.z.mul(Math.sin(LEAN)))).toVar();
  const front = smoothstep(0, 0.12, p.y.mul(Math.sin(LEAN)).add(p.z.mul(Math.cos(LEAN))));
  const r = at.length().toVar();
  /** Around the flower from its top, 0 to 1. */
  const turn = fract(atan(at.x, at.y).div(TAU).add(1)).toVar();
  const outline = (t: F, size: number, deep: number): F => cos(t.mul(TAU * 6)).mul(deep).add(size);
  const lineAt = (size: number, deep: number): F => {
    const slope = sin(turn.mul(TAU * 6)).mul(deep * 6).div(max(r, 0.12));
    return r.sub(outline(turn, size, deep)).abs().div(slope.mul(slope).add(1).sqrt());
  };
  const head = age.div(DRAWN).toVar();
  const behind = head.sub(turn).toVar();
  const drawn = smoothstep(0, 0.012, behind);
  const hue = (t: F): V3 => vec3(0.5, 0.52, 0.62).add(vec3(0.46, 0.44, 0.38).mul(cos(t.add(vec3(0.62, 0.3, 0.02)).mul(TAU))));
  const color = hue(turn).toVar();
  const outer = lineAt(0.44, 0.13).toVar();
  // Near its middle the flower has no line, though each angle of it lies near one.
  const clear = smoothstep(0.1, 0.26, r);
  const fresh = exp(behind.max(0).mul(-7)).mul(0.6).add(0.62);
  const px = max(r.fwidth(), 0.004);
  const bright = bump(outer, max(px, 0.017)).mul(1.15).add(bump(outer, 0.055).mul(0.2)).mul(clear).mul(drawn).mul(fresh);
  // When the line is closed, the flower fills with light from its middle, and a second one opens in it.
  const open = smoothstep(DRAWN, DRAWN + 5, age).toVar();
  const inside = smoothstep(0.02, -0.16, r.sub(outline(turn, 0.44, 0.13))).mul(smoothstep(open.mul(0.9), open.mul(0.9).sub(0.4), r)).mul(open);
  const inner = bump(lineAt(0.19, 0.05), max(px, 0.014)).mul(open).mul(0.7);
  const night = mix(vec3(0.02, 0.016, 0.06), vec3(0.006, 0.008, 0.028), smoothstep(0, 1.1, r));
  // It begins in the last light of an evening, so the change from a bright picture is a soft one.
  const evening = mix(vec3(0.42, 0.13, 0.1), vec3(0.035, 0.075, 0.22), smoothstep(-0.35, 0.75, latOf(p))).mul(smoothstep(11, 1.5, age));
  // The drone: four rotors around a lit body. After the last petal it flies away.
  const away = smoothstep(DRAWN, DRAWN + 3.4, age).toVar();
  const ahead = min(head, 1);
  const from = vec2(sin(ahead.mul(TAU)), cos(ahead.mul(TAU))).mul(outline(ahead, 0.44, 0.13).add(away.mul(away).mul(0.75)));
  const own = at.sub(from).div(0.05).toVar();
  const rotor = min(vec2(abs(own.x).sub(1), abs(own.y).sub(0.62)).length(), own.mul(vec2(0.62, 1.15)).length());
  const drone = smoothstep(0.66, 0.36, rotor).mul(away.oneMinus().mul(6).min(1)).mul(smoothstep(0, 0.5, age));
  return night
    .add(evening)
    .add(color.mul(bright).mul(0.92))
    .add(color.mul(inside).mul(0.17))
    .add(hue(turn.add(0.4)).mul(inner))
    .mul(front)
    .add(vec3(0.95, 1, 0.98).mul(drone).mul(front));
};

/** A globe of neon lines that turns slowly. */
const globe: Draw = (p, age) => {
  const axis = vec3(0.24, 0.95, 0.2).normalize();
  const side = vec3(0.97, -0.245, 0).normalize();
  const s = dot(p, axis).toVar();
  const round = atan(dot(p, side), dot(p, side.cross(axis))).mul(12 / TAU).add(age.mul(12 / 48)).toVar();
  const wide = s.mul(s).oneMinus().max(0.02).sqrt().toVar();
  const half = float(0.026).mul(12 / TAU).div(wide).min(0.5).toVar();
  const w = round.fwidth().min(1).toVar();
  const lines = covered(round, float(0.5).sub(half), float(0.5).add(half), max(w, 0.02)).clamp(0, 1);
  const off = fract(round).sub(0.5).abs().mul(wide).mul(TAU / 12);
  const height = asin(s.clamp(-1, 1)).mul(9 / Math.PI).add(0.5).toVar();
  const level = fract(height).sub(0.5).abs().mul(Math.PI / 9).toVar();
  const levels = bump(level, max(height.fwidth().mul(Math.PI / 9), 0.017));
  const glow = bump(off, 0.085).mul(0.24).add(bump(level, 0.07).mul(0.14));
  const color = mix(vec3(1, 0.1, 0.55), vec3(0.06, 0.62, 1), smoothstep(-0.3, 0.85, p.y.add(sin(age.mul(0.21)).mul(0.25)))).toVar();
  const back = mix(vec3(0.045, 0.008, 0.075), vec3(0.006, 0.02, 0.085), smoothstep(-0.2, 0.8, p.y));
  return back.add(color.mul(lines.mul(0.95).add(levels.mul(0.42)).add(glow)));
};

export const DRAW: Record<Picture, Draw> = { rings, moonrise, dunes, planet, water, line, globe };
