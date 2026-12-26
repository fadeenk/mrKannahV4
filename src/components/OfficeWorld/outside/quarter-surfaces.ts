import type { Node } from "three/webgpu";
import { abs, atan, clamp, cos, cross, dot, exp, float, floor, fract, If, length, max, min, mix, sin, smoothstep, step, texture, vec2, vec3 } from "three/tsl";
import { SUNLIGHT } from "./city-light";
import { TO_CITY_SUN } from "./quarter-light";
import { clear, type Look, type Pixel } from "./quarter-pixel";
import { PANE, PATTERN } from "./quarter-writer.ts";
import { covered, hash2 } from "./rooms";
import { hazeColor } from "./sky";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V2 = Node<"vec2">;

/** Roof tiles, roof edges, and everything plain that shows a pattern from near by. */

/** Clay tiles: rows across the slope, each the width of a hand apart. */
const TILE = { wide: 0.31, long: 0.37 } as const;

export function drawTiles({ p, w, n, code, seed, extra, stain }: Pixel, look: Look): void {
  const { albedo, normal, dim, gloss } = look;
  const a = p.x.div(TILE.wide).add(seed.mul(31)).toVar();
  const b = p.y.div(TILE.long).toVar();
  const fineA = clear(TILE.wide, w.x).toVar();
  const fineB = clear(TILE.long, w.y).toVar();
  If(code.greaterThan(0.5), () => {
    // Round tiles over a ridge: a joint every step, and each has its own tone.
    const f = fract(p.y.div(0.42)).toVar();
    const fine = clear(0.42, w.y);
    albedo.mulAssign(mix(1, hash2(vec2(floor(p.y.div(0.42)), seed.mul(977))).mul(0.4).add(0.82), fine));
    dim.assign(mix(0.92, mix(1.08, 0.55, smoothstep(0.82, 0.97, f)), fine));
  }).Else(() => {
    const isFlat = step(0.5, extra).toVar();
    // Flat tiles lie in bond, round ones one below the other.
    const place = vec2(a.add(floor(b).mul(0.5).mul(isFlat)), b).toVar();
    const tile = floor(place).toVar();
    const f = fract(place).toVar();
    const own = hash2(tile.add(floor(seed.mul(97)))).toVar();
    const swell = a.mul(Math.PI * 2);
    // The light turns with the round of each row of tiles.
    const side = cross(vec3(0, 1, 0), n).normalize();
    normal.assign(n.add(side.mul(sin(swell)).mul(isFlat.oneMinus()).mul(fineA).mul(0.62)).normalize());
    const valley = smoothstep(-1, 0.1, cos(swell)).mul(0.55).add(0.45);
    const gap = smoothstep(0, 0.07, min(f.x, f.x.oneMinus())).mul(0.4).add(0.6);
    const lip = smoothstep(0.98, 0.78, f.y).mul(0.46).add(0.54);
    dim.assign(mix(0.85, mix(valley, gap, isFlat), fineA).mul(mix(0.93, lip, fineB)));
    const single = mix(1, own.mul(own).mul(0.62).add(0.76), fineA.mul(fineB));
    albedo.mulAssign(single);
    // Some of them burned darker or redder in the kiln.
    albedo.mulAssign(mix(vec3(1), mix(vec3(1.12, 0.93, 0.82), vec3(0.86, 0.95, 1.04), step(0.5, fract(own.mul(7.1)))), step(0.6, fract(own.mul(13.7))).mul(fineA.mul(fineB)).mul(0.8)));
  });
  albedo.mulAssign(stain.g.mul(0.5).add(stain.r.mul(0.24)).add(0.64));
  gloss.assign(0.34);
}

export function drawEave({ p, w, code, pane, extra }: Pixel, look: Look): void {
  const { albedo, dim } = look;
  const tiles = pane.rgb.mul(pane.rgb).toVar();
  const isRake = step(0.5, code).toVar();
  const isTile = smoothstep(-0.5, 0.5, p.y.sub(0.2).div(w.y)).toVar();
  // A round gutter: light on its upper half, then the thin dark gap under the tiles.
  const round_ = mix(0.6, 1.12, smoothstep(0.02, 0.13, p.y)).mul(mix(1, 0.5, smoothstep(0.155, 0.185, p.y)));
  const board = mix(round_, 1, isRake);
  const holes = covered(p.x.div(TILE.wide), float(0.3), float(0.94), w.x.div(TILE.wide));
  const ends = mix(mix(holes.mul(0.75).add(0.25), 1, isRake), 1, extra);
  albedo.assign(mix(albedo, tiles, isTile));
  dim.assign(mix(mix(0.86, board, clear(0.2, w.y)), ends, isTile));
}

/** A joint every `size` metres, `thick` metres wide: 1 on the plate, less in the joint, and its mean from far away. */
const plates = (v: F, size: number, thick: number, width: F): F => covered(v.div(size), float(thick / size / 2), float(1 - thick / size / 2), width.div(size));

export function drawPlain(px: Pixel, look: Look): void {
  const { shade, p, w, at, n, code, seed, pane, stain } = px;
  const { albedo, normal, dim, gloss } = look;
  const second = pane.rgb.mul(pane.rgb).toVar();
  const grain = texture(shade.clouds, at.xz.mul(0.37)).toVar();
  const till = (pattern: number): Node<"bool"> => code.lessThan(pattern + 0.5) as unknown as Node<"bool">;
  const wide = max(w.x, w.y).toVar();

  If(till(PATTERN.smooth), () => {
    gloss.assign(0.3);
  })
    .ElseIf(till(PATTERN.concrete), () => {
      const joints = plates(p.x.add(0.3), 2.8, 0.05, w.x).mul(plates(p.y, 2.6, 0.05, w.y));
      const spill = smoothstep(0.62, 0.8, texture(shade.clouds, at.xz.mul(0.11).add(seed)).r);
      albedo.mulAssign(joints.mul(0.5).add(0.5).mul(stain.g.mul(0.3).add(0.82)).mul(grain.a.mul(0.12).add(0.94)).mul(mix(1, 0.66, spill)));
      gloss.assign(0.5);
    })
    .ElseIf(till(PATTERN.block), () => {
      const row = floor(p.y.div(0.2)).toVar();
      const a = p.x.div(0.4).add(row.mul(0.5)).toVar();
      const fine = clear(0.2, w.y).mul(clear(0.4, w.x)).toVar();
      const own = hash2(vec2(floor(a), row)).toVar();
      const mortar = min(smoothstep(0, 0.05, min(fract(a), fract(a).oneMinus())), smoothstep(0, 0.1, fract(p.y.div(0.2))));
      albedo.mulAssign(mix(0.95, mortar.mul(0.32).add(0.68).mul(own.mul(0.22).add(0.88)), fine));
      albedo.mulAssign(stain.g.mul(0.26).add(0.84).mul(mix(0.72, 1, smoothstep(0, 0.4, p.y))));
    })
    .ElseIf(till(PATTERN.gravel), () => {
      const beds = texture(shade.clouds, at.xz.mul(0.019).add(seed.mul(3))).level(float(0)).r;
      albedo.assign(mix(albedo, second, smoothstep(0.5, 0.56, beds.add(grain.g.sub(0.5).mul(0.1))).mul(pane.w)));
      albedo.mulAssign(grain.a.mul(0.75).add(grain.g.mul(0.3)).add(0.46).mul(stain.g.mul(0.24).add(0.86)));
      gloss.assign(0.12);
    })
    .ElseIf(till(PATTERN.coat), () => {
      // Dust lies where the last rain stood.
      const pond = smoothstep(0.5, 0.68, texture(shade.clouds, at.xz.mul(0.052).add(seed)).r);
      albedo.mulAssign(mix(vec3(1), vec3(0.6, 0.53, 0.45), pond.mul(0.7)).mul(stain.g.mul(0.24).add(0.8)));
      albedo.mulAssign(plates(p.x, 1.9, 0.09, w.x).mul(0.18).add(0.82));
      gloss.assign(pond.mul(0.75).add(0.15));
    })
    .ElseIf(till(PATTERN.grille), () => {
      const bars = covered(p.y.div(0.1), float(0.45), float(1), w.y.div(0.1));
      const frame = max(step(p.x, 0.07), max(step(p.y, 0.09), 0));
      albedo.mulAssign(mix(bars.mul(0.72).add(0.28), 1, frame));
    })
    .ElseIf(till(PATTERN.slats), () => {
      const beam = covered(p.x.div(0.32), float(0.42), float(1), w.x.div(0.32));
      dim.assign(beam.mul(0.8).add(0.2));
    })
    .ElseIf(till(PATTERN.pavers), () => {
      const row = floor(p.y.div(0.42)).toVar();
      const a = p.x.div(0.62).add(row.mul(0.37)).toVar();
      const fine = clear(0.42, w.y).mul(clear(0.62, w.x)).toVar();
      const own = hash2(vec2(floor(a), row).add(floor(seed.mul(53)))).toVar();
      const joint = min(smoothstep(0, 0.055, min(fract(a), fract(a).oneMinus())), smoothstep(0, 0.08, min(fract(p.y.div(0.42)), fract(p.y.div(0.42)).oneMinus())));
      albedo.mulAssign(mix(0.93, joint.mul(0.4).add(0.6).mul(own.mul(0.34).add(0.83)), fine).mul(stain.g.mul(0.2).add(0.88)));
      gloss.assign(0.42);
    })
    .ElseIf(till(PATTERN.stepping), () => {
      const slab = covered(p.y.div(0.95), float(0.1), float(0.9), w.y.div(0.95)).mul(smoothstep(w.x.mul(0.5), w.x.mul(-0.5), abs(p.x.sub(floor(p.x)).sub(0.5)).sub(2)));
      const stones = second.mul(grain.a.mul(0.75).add(grain.g.mul(0.3)).add(0.46));
      albedo.assign(mix(stones, albedo.mul(grain.a.mul(0.14).add(0.92)), slab));
      gloss.assign(slab.mul(0.4));
    })
    .ElseIf(till(PATTERN.lawn), () => {
      albedo.mulAssign(grain.a.mul(0.6).add(grain.g.mul(0.5)).add(stain.r.mul(0.4)).add(0.28));
    })
    .ElseIf(till(PATTERN.planks), () => {
      const a = p.x.div(0.16);
      const own = hash2(vec2(floor(a), floor(seed.mul(211))));
      const line = mix(0.92, smoothstep(0, 0.12, min(fract(a), fract(a).oneMinus())).mul(0.5).add(0.5).mul(own.mul(0.36).add(0.82)), clear(0.16, w.x));
      albedo.mulAssign(line.mul(stain.a.mul(0.25).add(0.87)));
    })
    .ElseIf(till(PATTERN.screen), () => {
      // Pierced blocks: a ring in each, open around it.
      const f = fract(p.div(0.3)).sub(0.5).toVar();
      const r = length(f).toVar();
      const solid = max(smoothstep(0.1, 0.06, abs(r.sub(0.3))), smoothstep(0.4, 0.45, max(abs(f.x), abs(f.y))));
      const fine = clear(0.3, wide);
      dim.assign(mix(0.62, solid.mul(0.85).add(0.15), fine));
    })
    .ElseIf(till(PATTERN.stone), () => {
      const row = floor(p.y.div(0.12)).toVar();
      const a = p.x.div(0.44).add(hash2(vec2(row, 3))).toVar();
      const fine = clear(0.12, w.y);
      const own = hash2(vec2(floor(a), row));
      const joint = min(smoothstep(0, 0.16, fract(p.y.div(0.12))), smoothstep(0, 0.06, fract(a)));
      albedo.mulAssign(mix(0.88, joint.mul(0.5).add(0.5).mul(own.mul(0.7).add(0.6)), fine));
    })
    .ElseIf(till(PATTERN.fan), () => {
      // The fan of a machine under its round grille.
      const c = p.sub(pane.xy.mul(PANE * 0.5)).toVar();
      const r = length(c).div(pane.x.mul(PANE * 0.5)).toVar();
      const blades = sin(atan(c.y, c.x).mul(4)).mul(0.5).add(0.5);
      const hole = smoothstep(0.84, 0.76, r).mul(smoothstep(0.12, 0.2, r));
      albedo.mulAssign(mix(1, blades.mul(0.18).add(0.16), hole));
    })
    .ElseIf(till(PATTERN.ashlar), () => {
      // Long pale stones in courses.
      const row = floor(p.y.div(0.24)).toVar();
      const a = p.x.div(0.78).add(hash2(vec2(row, 7))).toVar();
      const fine = clear(0.24, w.y).mul(clear(0.78, w.x)).toVar();
      const own = hash2(vec2(floor(a), row.add(floor(seed.mul(61))))).toVar();
      const joint = min(smoothstep(0, 0.1, fract(p.y.div(0.24))), smoothstep(0, 0.035, fract(a)));
      albedo.mulAssign(mix(0.92, joint.mul(0.45).add(0.55).mul(own.mul(0.42).add(0.78)), fine));
      gloss.assign(0.25);
    })
    .Else(() => {
      // Cells of silicon between thin bright lines.
      const lines = plates(p.x, 0.16, 0.012, w.x).mul(plates(p.y, 0.16, 0.012, w.y));
      const frame = step(0.05, p.y).toVar();
      albedo.assign(mix(vec3(0.34, 0.37, 0.42), albedo, lines.mul(frame)));
      gloss.assign(0.9);
    });
  // A flat thing in the sun is never one tone.
  albedo.mulAssign(grain.g.mul(0.1).add(0.95));
  normal.assign(n);
}

/** Half a width and half a depth to the edge of the water, metres; negative in the water. */
function shore(q: V2, half: V2, kidney: F): F {
  const r = 0.55;
  const d = abs(q).sub(half).add(r).toVar();
  const straight = length(max(d, 0)).add(min(max(d.x, d.y), 0)).sub(r);
  // Two rounds that melt into each other, with a bay on one side.
  const [ra, rb] = [half.y, half.y.mul(0.8)];
  const a = length(q.sub(vec2(half.x.sub(ra).negate(), 0))).sub(ra).toVar();
  const b = length(q.sub(vec2(half.x.sub(rb), half.y.mul(-0.2)))).sub(rb).toVar();
  const soft = float(1.5);
  const h = clamp(b.sub(a).div(soft).mul(0.5).add(0.5), 0, 1).toVar();
  const melted = mix(b, a, h).sub(soft.mul(h).mul(h.oneMinus())).add(0.12);
  return mix(straight, melted, kidney);
}

const WATER = vec3(0.09, 0.56, 0.62);
const DEEP = vec3(0.02, 0.3, 0.43);

export function drawWater(px: Pixel, look: Look): void {
  const { levels, shade, p, w, at, ray, code, pane, stain } = px;
  const { clock, rain } = weatherOf(levels);
  const { albedo, gloss, atNight, byDay } = look;
  const half = pane.xy.mul(PANE * 0.5).sub(0.36).toVar();
  const kidney = step(0.5, pane.z).toVar();
  const wide = max(w.x, w.y).toVar();
  const d = shore(p, half, kidney).toVar();
  const isWater = smoothstep(wide.mul(0.5), wide.mul(-0.5), d).toVar();
  const isEdge = smoothstep(wide.mul(0.5), wide.mul(-0.5), d.sub(0.34)).toVar();
  // Beyond the pale edge stones the same plates go on that lie around the pool.
  const paved = plates(p.x, 0.62, 0.04, w.x).mul(plates(p.y, 0.42, 0.04, w.y)).mul(0.35).add(0.65);
  const stones = covered(atan(p.y, p.x).mul(7), float(0.05), float(0.95), wide).mul(0.12).add(0.88);
  albedo.assign(mix(albedo.mul(0.6).mul(paved), albedo.mul(mix(1, stones, clear(0.5, wide))), isEdge).mul(isWater.oneMinus()));
  gloss.assign(isWater.oneMinus().mul(0.4));

  const ripple = texture(shade.clouds, at.xz.mul(0.11).add(vec2(clock.mul(0.006), clock.mul(-0.0045)))).toVar();
  const lines = texture(shade.clouds, at.xz.mul(0.19).add(vec2(clock.mul(-0.011), clock.mul(0.009)))).b.mul(ripple.b).toVar();
  If(isWater.greaterThan(0.001), () => {
    // The ray bends into the water and lands on the floor or on steps at one end.
    const wave = vec3(ripple.g.sub(0.5), 0, ripple.b.sub(0.4)).mul(mix(0.12, 0.3, rain)).toVar();
    const up = vec3(0, 1, 0).add(wave).normalize().toVar();
    const inShore = shore(p.add(ray.xz.mul(1.1)), half, kidney).negate().toVar();
    const steps = smoothstep(half.x.sub(1.5), half.x.sub(1.35), p.x.add(ripple.g.mul(0.12))).mul(kidney.oneMinus());
    const deep = smoothstep(0, 1.6, inShore).mul(steps.mul(0.6).oneMinus()).toVar();
    const net = smoothstep(0.2, 0.62, lines).mul(smoothstep(0.4, 0.12, wide));
    const water = mix(WATER.mul(1.12), DEEP.mul(1.25), deep).toVar();
    const bounce = ray.reflect(up).toVar();
    const slant = float(1).sub(max(dot(ray, up).negate(), 0)).max(0).pow(5).mul(0.9).add(0.03).toVar();

    const sky = hazeColor(levels, vec3(bounce.x, abs(bounce.y), bounce.z));
    const lamp = code.mul(mix(0.85, 1.25, exp(abs(p.x.div(half.x)).oneMinus().mul(-2.2)))).toVar();
    const lit = mix(vec3(0.08, 0.86, 0.88), vec3(0.015, 0.4, 0.62), deep).mul(lamp).mul(net.mul(0.55).add(0.75)).mul(0.82);
    atNight.assign(lit.add(sky.mul(slant.mul(1.6).add(0.05))).add(vec3(0.003, 0.012, 0.016)).mul(isWater));

    const sun = SUNLIGHT.mul(TO_CITY_SUN.y).mul(px.open);
    const floor_ = water.mul(sun.mul(net.mul(0.5).add(0.62)).mul(0.36).add(vec3(0.2, 0.3, 0.36)));
    const glint = SUNLIGHT.mul(exp(dot(bounce, TO_CITY_SUN).sub(1).mul(160))).mul(2.4);
    byDay.assign(floor_.mul(stain.g.mul(0.08).add(0.96)).add(vec3(0.36, 0.52, 0.8).mul(slant)).add(glint).mul(isWater));
  });
}
