import type { Texture } from "three";
import type { Node } from "three/webgpu";
import { abs, cameraPosition, cos, cross, Discard, dot, float, floor, fract, If, length, max, min, mix, sin, smoothstep, step, texture, vec2, vec3 } from "three/tsl";
import type { Levels } from "../render/levels";
import { AXIS } from "./court-plan.ts";
import { rings } from "./relief";
import { covered, hash2 } from "./rooms";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/** The surfaces of the Spanish court. All patterns are worked out for each pixel, so they stay sharp from one metre. */

/** What a surface may ask for. */
export type Spot = {
  levels: Levels;
  clouds: Texture;
  /** Cells of the pattern, and how many of them a pixel covers. */
  cell: V2;
  wide: V2;
  at: V3;
  n: V3;
  ray: V3;
  /** Metres that a pixel covers, and metres over the street. */
  pixel: F;
  high: F;
  seed: F;
  use: F;
  /** The second whole number of the paint. */
  more: F;
  /** Metres on the plane of the surface, with their slopes. */
  place: V2;
  slopeX: V2;
  slopeY: V2;
  /** Ways of `place` in the world. */
  right: V3;
  up: V3;
};

/** What a surface answers. It starts with the colour of its paint. */
export type Skin = {
  albedo: V3;
  normal: V3;
  /** Share of the light that the relief lets through. */
  dim: F;
  /** How strongly it mirrors, 0 to 1, and how much more it does when it is wet. */
  gloss: F;
  soaks: F;
  /** Share of the sun that shines through from behind. */
  thin: F;
};

/** A soft noise of the page's own picture, scaled to `scale` pictures a metre. Its slopes come along, so it may stand in a branch. */
export const noise = ({ clouds, place, slopeX, slopeY, seed }: Spot, across: number, up: number, own = 0): V4 =>
  texture(clouds, place.mul(vec2(across, up)).add(seed.mul(own)))
    .grad(slopeX.mul(vec2(across, up)), slopeY.mul(vec2(across, up)))
    .toVar() as unknown as V4;

/** 1 while a detail of `size` metres is some pixels large, 0 when it is smaller than two. */
const near = (size: number, pixel: F): F => smoothstep(size * 0.5, size * 0.16, pixel);

/** Lime wash: clouds of many coats, streaks under the rain, earth on its foot, and the marks of the trowel from near by. */
export function drawStucco(spot: Spot, skin: Skin): void {
  const { place, slopeX, slopeY, clouds, pixel, high, n, right, up } = spot;
  const { albedo, normal, soaks } = skin;
  const large = noise(spot, 0.071, 0.063);
  const mid = noise(spot, 0.29, 0.33);
  const run = noise(spot, 0.83, 0.038);
  const upright = step(abs(n.y), 0.5).toVar();
  const cloud = large.g.mul(0.26).add(mid.g.mul(0.18)).add(run.g.mul(upright).mul(0.14)).add(0.72);
  albedo.mulAssign(cloud);
  // Old coats show through in warm patches, and a repair is a little paler.
  albedo.mulAssign(mix(vec3(1), vec3(0.95, 0.86, 0.74), smoothstep(0.5, 0.74, mid.r).mul(0.5)));
  albedo.mulAssign(mix(vec3(1), vec3(1.07, 1.06, 1.04), smoothstep(0.6, 0.63, large.r)));
  const foot = smoothstep(0.75, 0.02, high.sub(mid.g.mul(0.5).sub(0.2))).mul(upright);
  albedo.assign(mix(albedo, albedo.mul(vec3(0.62, 0.46, 0.33)), foot.mul(0.72)));
  soaks.assign(0.16);
  If(pixel.lessThan(0.02), () => {
    const scale = 1.15;
    const height = (dx: number, dy: number): F => {
      const t = texture(clouds, place.add(vec2(dx, dy)).mul(scale)).grad(slopeX.mul(scale), slopeY.mul(scale));
      return t.g.mul(0.7).add(t.a.mul(0.16)) as unknown as F;
    };
    const here = height(0, 0).toVar();
    const step_ = 0.006;
    const slope = vec2(height(step_, 0).sub(here), height(0, step_).sub(here)).mul(near(0.03, pixel)).mul(1.05).toVar();
    normal.assign(normal.sub(right.mul(slope.x)).sub(up.mul(slope.y)).normalize());
    albedo.mulAssign(mix(1, here.mul(0.3).add(0.88), near(0.03, pixel)));
    // A few hairline cracks.
    const crack = texture(clouds, place.mul(0.23).add(0.4)).grad(slopeX.mul(0.23), slopeY.mul(0.23)).b;
    albedo.mulAssign(smoothstep(0.985, 1, crack).mul(near(0.012, pixel)).mul(smoothstep(0.55, 0.7, mid.r)).mul(0.4).oneMinus());
  });
}

const COBALT = vec3(0.022, 0.075, 0.3);
const CREAM = vec3(0.74, 0.68, 0.54);
const OCHRE = vec3(0.66, 0.31, 0.045);
const GREEN = vec3(0.04, 0.22, 0.12);
const BRICK = vec3(0.4, 0.1, 0.035);

/** Burnt clay: roof tiles, paving and pots. Whole numbers of the cells lie on the joints. */
export function drawClay(spot: Spot, skin: Skin): void {
  const { cell, wide, seed, use, n, pixel } = spot;
  const { albedo, dim, soaks, gloss, normal } = skin;
  const paint = vec3(albedo).toVar();
  const stain = noise(spot, 0.13, 0.13, 3);
  const speck = noise(spot, 0.9, 0.9, 7);
  const many = step(0.5, use).toVar();
  const isFloor = step(0.985, n.y).toVar();
  const tile = floor(cell.add(1e-3)).toVar();
  const f = fract(cell.add(1e-3)).toVar();
  const width = max(wide.x, wide.y).toVar();
  const fine = smoothstep(0.75, 0.3, width).toVar();
  const own = mix(fract(seed.mul(7.3)), hash2(tile.add(floor(seed.mul(64)))), many).toVar();
  const other = fract(own.mul(13.7)).toVar();
  const burnt = mix(vec3(0.33, 0.125, 0.058), vec3(0.53, 0.22, 0.1), own);
  const single = mix(burnt, mix(vec3(0.6, 0.36, 0.2), vec3(0.47, 0.155, 0.064), step(0.42, other)), step(0.7, own).mul(0.8));
  const floorTone = mix(vec3(0.33, 0.135, 0.066), vec3(0.45, 0.21, 0.11), own);
  const mean = mix(vec3(0.46, 0.195, 0.092), vec3(0.39, 0.172, 0.088), isFloor);
  albedo.assign(mix(mean, mix(single, floorTone, isFloor), max(fine, many.oneMinus())).mul(paint));
  // Sun and lichen bleach roofs in patches; steps polish the floors.
  const old = smoothstep(0.42, 0.8, stain.g.mul(0.7).add(speck.g.mul(0.35)));
  albedo.assign(mix(albedo, vec3(0.43, 0.33, 0.21).mul(paint), old.mul(mix(0.5, 0.2, isFloor))));
  albedo.mulAssign(speck.a.mul(0.2).add(speck.g.mul(0.34)).add(0.74));

  // The lip of each tile lies over the next one and throws a line of shade on it.
  const lip = mix(0.93, smoothstep(0.99, 0.86, f.y).mul(0.62).add(0.38), smoothstep(0.5, 0.2, wide.y));
  const rowsX = covered(cell.x, float(0.022), float(0.978), wide.x);
  const rowsY = covered(cell.y, float(0.022), float(0.978), wide.y);
  const joint = rowsX.mul(rowsY).toVar();
  dim.mulAssign(mix(1, mix(lip, 1, isFloor), many));
  albedo.assign(mix(albedo, mix(vec3(0.3, 0.24, 0.17), albedo, joint), many.mul(isFloor)));
  // No two tiles of a floor lie quite level.
  const tilt = vec3(own.sub(0.5), 0, other.sub(0.5)).mul(0.03).mul(isFloor).mul(fine).mul(many);
  normal.assign(normal.add(tilt).normalize());
  gloss.assign(isFloor.mul(0.1));
  soaks.assign(mix(0.42, 0.95, isFloor));

  // Small painted squares stand on every second corner of the patio.
  If(use.greaterThan(1.5), () => {
    const corner = floor(cell.add(0.5)).toVar();
    const q = cell.sub(corner).toVar();
    const isEven = step(fract(corner.x.add(corner.y).mul(0.5)), 0.25);
    const d = abs(q.x).add(abs(q.y)).toVar();
    const soft = width.max(0.004);
    const inset = smoothstep(soft, soft.negate(), d.sub(0.215)).mul(isEven).toVar();
    const flower = smoothstep(soft, soft.negate(), max(abs(q.x), abs(q.y)).sub(0.075));
    const dot_ = smoothstep(soft, soft.negate(), length(q).sub(0.035));
    const painted = mix(mix(CREAM, COBALT, max(flower, smoothstep(soft.negate(), soft, d.sub(0.17)))), OCHRE, dot_).mul(0.9);
    const far = smoothstep(0.5, 0.2, width);
    albedo.assign(mix(albedo, mix(vec3(0.3, 0.26, 0.24), painted, far), inset.mul(mix(0.55, 1, far))));
    gloss.assign(mix(gloss, 0.8, inset.mul(near(0.4, pixel))));
  });
}

/** The ends of round tiles: a rim of clay around the dark. Everything beside them is cut away. */
export function drawMouths({ cell, wide, seed }: Spot, skin: Skin): void {
  const across = fract(cell.x).sub(0.5).mul(0.24);
  const r = length(vec2(across, cell.y.mul(0.106).add(0.004))).div(0.104).toVar();
  Discard(r.greaterThan(1));
  const own = hash2(vec2(floor(cell.x), floor(seed.mul(64))));
  const clay = mix(vec3(0.33, 0.125, 0.058), vec3(0.56, 0.25, 0.12), own);
  const rim = smoothstep(0.83, 0.88, r).mul(smoothstep(0.5, 0.15, wide.x)).toVar();
  skin.albedo.assign(mix(mix(vec3(0.02, 0.011, 0.007), vec3(0.09, 0.04, 0.022), smoothstep(0.2, 0.5, wide.x)), clay, rim));
}

/** Painted and glazed tiles, one pattern for each `use`. */
export function drawTile(spot: Spot, skin: Skin): void {
  const { cell, wide, use } = spot;
  const { albedo, normal, gloss, right, up } = { ...skin, ...spot };
  const paint = vec3(albedo).toVar();
  const tile = floor(cell.add(1e-3)).toVar();
  const q = fract(cell.add(1e-3)).sub(0.5).toVar();
  const soft = max(wide.x, wide.y).mul(0.6).max(0.006).toVar();
  const own = hash2(tile.add(3.3)).toVar();
  const on = (d: F): F => smoothstep(soft, soft.negate(), d);
  const a = abs(q).toVar();
  const far = smoothstep(0.55, 0.22, soft).toVar();
  const till = (k: number): Node<"bool"> => use.lessThan(k + 0.5) as unknown as Node<"bool">;
  const mean = vec3(0.3, 0.27, 0.27).toVar();
  If(till(0), () => {
    // A star of eight points between green quarters.
    const square = max(a.x, a.y).sub(0.295);
    const turned = a.x.add(a.y).sub(0.42);
    const star = min(square, turned).toVar();
    const corner = length(a.sub(0.5)).toVar();
    albedo.assign(CREAM);
    albedo.assign(mix(albedo, GREEN, on(corner.sub(0.225))));
    albedo.assign(mix(albedo, OCHRE, on(corner.sub(0.11))));
    albedo.assign(mix(albedo, COBALT, on(star)));
    albedo.assign(mix(albedo, CREAM, on(min(max(a.x, a.y).sub(0.2), a.x.add(a.y).sub(0.285)))));
    albedo.assign(mix(albedo, OCHRE, on(length(q).sub(0.13))));
    albedo.assign(mix(albedo, BRICK, on(length(q).sub(0.05))));
    mean.assign(vec3(0.36, 0.33, 0.29));
  })
    .ElseIf(till(1), () => {
      // Rings that close over four tiles.
      const one = length(q.sub(vec2(-0.5, -0.5)));
      const two = length(q.sub(vec2(0.5, 0.5)));
      const r = min(one, two).toVar();
      albedo.assign(CREAM);
      albedo.assign(mix(albedo, COBALT, on(abs(r.sub(0.5)).sub(0.085))));
      albedo.assign(mix(albedo, OCHRE, on(abs(r.sub(0.31)).sub(0.035))));
      albedo.assign(mix(albedo, GREEN, on(r.sub(0.17))));
      albedo.assign(mix(albedo, COBALT, on(length(a.sub(vec2(0.5, 0.5)).mul(step(0, q.x.mul(q.y).negate()))).sub(0.12)).mul(step(0, q.x.mul(q.y).negate()))));
      mean.assign(vec3(0.38, 0.36, 0.36));
    })
    .ElseIf(till(2), () => {
      const isOdd = step(0.25, fract(tile.x.add(tile.y).mul(0.5)));
      const deep = mix(COBALT, mix(GREEN, COBALT, step(0.3, own)), isOdd);
      albedo.assign(mix(mix(CREAM, vec3(0.62, 0.42, 0.14), step(0.8, own)), deep, isOdd));
      albedo.assign(mix(albedo, mix(COBALT, CREAM, isOdd), on(a.x.add(a.y).sub(0.17))));
      mean.assign(vec3(0.36, 0.35, 0.37));
    })
    .Else(() => {
      albedo.assign(mix(vec3(0.03, 0.2, 0.2), vec3(0.06, 0.36, 0.33), own));
      mean.assign(vec3(0.045, 0.28, 0.265));
    });
  // Every tile was painted by hand and fired a little lighter or darker.
  albedo.mulAssign(own.mul(0.28).add(0.86));
  const grout = smoothstep(float(0.5), float(0.482).sub(soft.mul(0.5)), max(a.x, a.y));
  albedo.assign(mix(vec3(0.46, 0.41, 0.33), albedo, grout));
  albedo.assign(mix(mean, albedo, far).mul(paint));
  // The glaze stands in a flat cushion and no tile lies quite flat, so each one mirrors a different spot.
  const lean = vec2(own.sub(0.5), fract(own.mul(7.7)).sub(0.5)).mul(0.05).add(q.mul(abs(q)).mul(0.16)).mul(far);
  normal.assign(normal.add(right.mul(lean.x)).add(up.mul(lean.y)).normalize());
  gloss.assign(mix(0.45, 1, far));
}

/** Boards, beams and doors; the grain runs along the second number of the cells. */
export function drawWood({ clouds, cell, seed, pixel }: Spot, skin: Skin): void {
  const { albedo, soaks } = skin;
  const grain = texture(clouds, vec2(cell.x.mul(3.1).add(seed.mul(5)), cell.y.mul(0.22).add(seed.mul(9)))).level(smoothstep(0.004, 0.06, pixel).mul(6));
  const own = fract(seed.mul(5.7)).mul(0.3).add(0.85);
  albedo.mulAssign(grain.g.mul(0.95).add(grain.a.mul(0.25)).add(0.42).mul(own));
  soaks.assign(0.35);
}

/** A leaf of a shutter: slats in a frame. The cells count metres from its middle. */
export function drawLouver(spot: Spot, skin: Skin): void {
  const { cell, wide, pixel, use, more } = spot;
  const { albedo, normal, dim } = skin;
  drawWood(spot, skin);
  const edge = min(more.div(200).sub(abs(cell.x)), min(use.div(100).sub(abs(cell.y)), abs(cell.y).add(0.024))).toVar();
  const inside = smoothstep(pixel.mul(-0.6), pixel.mul(0.6), edge.sub(0.058)).toVar();
  const groove = smoothstep(0.014, 0.002, abs(edge.sub(0.066))).mul(near(0.03, pixel)).mul(0.5).oneMinus();
  const pitch = 0.052;
  const open = covered(cell.y.div(pitch), float(0), float(0.78), wide.y.div(pitch));
  const slope = near(0.05, pixel);
  const f = fract(cell.y.div(pitch));
  normal.assign(normal.add(vec3(0, slope.mul(0.75).mul(inside), 0)).normalize());
  dim.mulAssign(mix(1, open.mul(0.72).add(0.28).mul(mix(1, smoothstep(0.86, 0.2, f).mul(0.3).add(0.78), slope)), inside).mul(groove));
  albedo.mulAssign(1.02);
}

/** Bare earth and fine gravel. */
export function drawEarth(spot: Spot, skin: Skin): void {
  const { place, pixel } = spot;
  const { albedo, normal, soaks } = skin;
  const large = noise(spot, 0.045, 0.045);
  const mid = noise(spot, 0.31, 0.31);
  const speck = noise(spot, 1.4, 1.4);
  albedo.mulAssign(large.g.mul(0.5).add(mid.g.mul(0.36)).add(0.55));
  albedo.assign(mix(albedo, vec3(0.46, 0.35, 0.24), smoothstep(0.52, 0.72, large.r).mul(0.5)));
  const p = place.mul(23).toVar();
  const h = hash2(floor(p)).toVar();
  const off = fract(p).sub(0.5).sub(vec2(h.sub(0.5), fract(h.mul(9.1)).sub(0.5)).mul(0.4)).toVar();
  const stone = smoothstep(0.36, 0.28, length(off).add(h.mul(0.12))).mul(step(0.35, fract(h.mul(5.3)))).mul(near(0.05, pixel)).toVar();
  albedo.mulAssign(mix(1, speck.a.mul(0.7).add(speck.g.mul(0.5)).add(0.4), smoothstep(0.03, 0.008, pixel).mul(0.75).add(0.25)));
  albedo.assign(mix(albedo, mix(vec3(0.5, 0.42, 0.33), vec3(0.3, 0.2, 0.14), fract(h.mul(3.7))), stone.mul(0.7)));
  normal.assign(normal.add(vec3(off.x, 0, off.y).mul(stone).mul(1.3)).normalize());
  soaks.assign(0.45);
}

/** The camera flies this far, metres, and a little more, behind the drone. */
const LEAVES_OPEN = 0.5;

/** Leaves are cut out of their sheets, and flowers too. Farther away fewer and larger ones stand for them. */
export function drawLeaves(spot: Spot, skin: Skin): void {
  const { at, cell, wide, seed, use, more } = spot;
  const { albedo, dim, thin, soaks } = skin;
  const width = max(wide.x, wide.y).toVar();
  If(use.greaterThan(0.5), () => {
    const h = hash2(floor(cell.mul(16)));
    albedo.mulAssign(mix(0.86, h.mul(0.9).add(0.42), smoothstep(0.05, 0.02, width)));
  }).Else(() => {
    // The sheet as a square from -1 to 1 whose rows of leaves run a way of their own, or a bush looks combed.
    const lean = vec2(cell.x.sub(0.5).mul(cell.y.mul(0.6).add(1.5)), cell.y.mul(2).sub(1)).toVar();
    // A leaf is about as long as a finger, whatever the size of its sheet.
    const most = more.div(5.5).max(1.6).toVar();
    const size = width.mul(most).mul(5.6).max(1).log2().ceil().clamp(0, 3).exp2().toVar();
    const count = most.div(size).max(1.6).toVar();
    const angle = seed.mul(39).toVar();
    const [c, s] = [cos(angle).toVar(), sin(angle).toVar()];
    const shift = vec2(seed.mul(20), seed.mul(7)).toVar();
    const q = vec2(lean.x.mul(c).sub(lean.y.mul(s)), lean.x.mul(s).add(lean.y.mul(c))).mul(count).add(shift).toVar();
    const id = floor(q).toVar();
    const h = hash2(id).toVar();
    const l = fract(q).sub(0.5).add(vec2(h.sub(0.5), fract(h.mul(7)).sub(0.5)).mul(0.24)).toVar();
    const way = h.mul(6.3).toVar();
    const turn = vec2(l.x.mul(cos(way)).sub(l.y.mul(sin(way))), l.x.mul(sin(way)).add(l.y.mul(cos(way)))).toVar();
    // Whole leaves are in or out, so the edge of the bush is made of leaves too.
    const middle = id.add(0.5).sub(shift).div(count).toVar();
    const root = vec2(middle.x.mul(c).add(middle.y.mul(s)), middle.y.mul(c).sub(middle.x.mul(s)));
    const round = (p: V2): F => float(1).sub(p.x.mul(1.06).abs().pow(3)).sub(p.y.add(0.08).mul(1.04).abs().pow(4));
    const blade = smoothstep(0.52, 0.42, vec2(turn.x.mul(1.5), turn.y.mul(0.95)).length()).mul(step(h.mul(0.6).add(0.12), round(root)));
    const small = smoothstep(0.1, 0.22, width).toVar();
    const cut = mix(blade, step(h.mul(0.5).add(0.25), round(lean)), small);
    // The camera behind the drone passes through crowns: leaves right before it would cover the picture.
    Discard(cut.lessThan(0.5).or(at.sub(cameraPosition).length().lessThan(LEAVES_OPEN)));
    const vein = smoothstep(0.02, 0.06, abs(turn.x)).mul(0.25).add(0.75);
    albedo.mulAssign(mix(h.mul(0.95).add(0.45).mul(mix(vein, 1, smoothstep(0.004, 0.02, width))), 0.86, small));
    dim.mulAssign(cell.y.mul(0.5).add(0.6));
  });
  thin.assign(0.7);
  soaks.assign(0.1);
}

/** Water in a basin of green glaze. Its light and its mirror come from the material, so it only bends its surface and shows its floor. */
export function drawWater({ levels, clouds, at, ray, pixel, use }: Spot, skin: Skin): void {
  const { clock, rain } = weatherOf(levels);
  const { albedo, normal, gloss, dim } = skin;
  const drift = vec2(clock.mul(0.021), clock.mul(-0.016));
  const still = smoothstep(0.03, 0.2, pixel).mul(5);
  const one = texture(clouds, at.xz.mul(0.42).add(drift)).level(still).toVar();
  const two = texture(clouds, at.xz.mul(0.61).sub(drift.yx.mul(1.3))).level(still).toVar();
  const slope = vec2(one.g.sub(two.r), two.g.sub(one.r)).mul(0.11).toVar();
  // Rings run out from where the streams of the fountain fall.
  const from = at.xz.sub(vec2(AXIS.x, AXIS.z)).toVar();
  const far = length(from).max(0.05).toVar();
  const beat = sin(far.mul(31).sub(clock.mul(7))).mul(smoothstep(2.1, 0.9, far)).mul(near(0.18, pixel)).mul(0.07);
  slope.addAssign(from.div(far).mul(beat));
  If(pixel.lessThan(0.03), () => {
    slope.addAssign(rings(at.xz, clock, rain.mul(levels.night)).mul(0.35).mul(near(0.06, pixel)));
  });
  normal.assign(vec3(slope.x, 1, slope.y).normalize());
  // The ray goes on through the water to the tiles of the floor.
  const seen = at.xz.add(ray.xz.div(ray.y.abs().max(0.3)).mul(0.22)).add(slope.mul(0.5));
  const tile = floor(seen.div(0.15));
  const joint = smoothstep(0.5, 0.45, max(abs(fract(seen.x.div(0.15)).sub(0.5)), abs(fract(seen.y.div(0.15)).sub(0.5))));
  const fine = near(0.12, pixel);
  const net = one.b.mul(two.b).mul(0.9).add(0.72);
  albedo.assign(mix(vec3(0.05, 0.27, 0.27), mix(vec3(0.03, 0.2, 0.22), vec3(0.08, 0.38, 0.36), hash2(tile)).mul(joint.mul(0.3).add(0.7)), fine).mul(net).mul(mix(1, 1.05, use)));
  gloss.assign(1);
  dim.assign(0.9);
}

/** The way of a round wire at this place of its strip, `side` from -1 to 1. */
export function wireNormal(axis: V3, ray: V3, side: F): V3 {
  const s = cross(axis, ray.negate()).normalize().toVar();
  const front = cross(s, axis).normalize().toVar();
  const c = side.clamp(-0.98, 0.98).toVar();
  return s.mul(c).add(front.mul(float(1).sub(c.mul(c)).sqrt())).normalize();
}

/** A shimmer over iron and bronze, so that a round of them is never one flat tone. */
export function drawPlain({ cell, seed, n }: Spot, skin: Skin): void {
  skin.albedo.mulAssign(sin(cell.y.mul(9).add(seed.mul(20))).mul(0.04).add(0.98));
  skin.gloss.assign(smoothstep(0.05, 0.02, dot(skin.albedo, vec3(0.333))).mul(0.32).add(0.06));
  skin.soaks.assign(step(0.6, n.y).mul(0.4));
}
