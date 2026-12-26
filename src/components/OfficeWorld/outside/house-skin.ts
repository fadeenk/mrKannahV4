import type { Texture } from "three";
import type { Node } from "three/webgpu";
import { abs, clamp, dFdx, dFdy, dot, float, floor, Fn, fract, max, mix, smoothstep, step, texture, vec2, vec3 } from "three/tsl";
import { covered, hash2 } from "./rooms";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

/**
 * Plaster and stone of our house, by the place in the world. The balcony part and the house around it both ask here,
 * so that their walls go on into each other.
 */

/** Metres that one tile of a picture covers (design/office/next/parts/balcony.py). */
export const PLASTER_TILE = 1.4;
export const STONE_TILE = 1.2;
/** Turns the pale stone of the picture into the honey colour of the house. */
const STONE_TONE = vec3(0.8, 0.73, 0.64);
/** The slabs of stone: their size, and where one begins, so that no joint runs along a pier. */
const PANEL = { wide: 1.15, high: 0.714, x: 0.35, y: 0.337 } as const;

const luma = (c: V3): F => dot(c, vec3(0.3, 0.6, 0.1));

/** Metres along a wall and up it, for a surface that faces `n`. */
export const onWall = (at: V3, n: V3): V2 => {
  const side = step(0.6, abs(n.x));
  const flat = step(0.6, abs(n.y));
  return vec2(mix(at.x, at.z, side), mix(at.y, at.z, flat));
};

/** Width of a pixel on the wall, metres. */
export const pixelOn = (uv: V2): F => max(abs(dFdx(uv)).add(abs(dFdy(uv))).x, abs(dFdx(uv)).add(abs(dFdy(uv))).y).max(1e-4);

/** How the colour of smooth plaster changes over a wall: broad clouds, faint streaks where water runs, dust at the foot. */
export const plasterTone = (clouds: Texture, uv: V2, high: F): F => {
  const broad = texture(clouds, uv.mul(vec2(0.11, 0.17))).g;
  const fine = texture(clouds, uv.mul(0.61).add(0.37)).a;
  const runs = texture(clouds, uv.mul(vec2(0.9, 0.035))).g;
  const dust = smoothstep(1.4, 0, high).mul(0.1);
  return broad.sub(0.5).mul(0.2).add(fine.sub(0.5).mul(0.09)).sub(smoothstep(0.55, 0.9, runs).mul(0.08)).add(1).sub(dust);
};

/** The slab of stone at a place: xy moves the picture so that no two are alike, z is its own tone, and w the joint around it. */
export const stoneSlab = Fn(([uv, pixel]: [V2, F]) => {
  const at = uv.sub(vec2(PANEL.x, PANEL.y)).div(vec2(PANEL.wide, PANEL.high)).toVar();
  const cell = floor(at).toVar();
  const h = hash2(cell.add(41)).toVar();
  const [px, py] = [pixel.div(PANEL.wide), pixel.div(PANEL.high)];
  const [gx, gy] = [0.006 / PANEL.wide, 0.006 / PANEL.high];
  const open = covered(at.x, float(gx), float(1 - gx), px.max(1e-4)).mul(covered(at.y, float(gy), float(1 - gy), py.max(1e-4)));
  const tone = h.sub(0.5).mul(0.16).add(1);
  return vec3(h.mul(7.3), tone, open.clamp(0, 1));
});

/** Where the picture of the stone is read, after its slab has moved it. */
export const stoneUv = (uv: V2, shift: F): V2 => uv.add(vec2(shift, shift.mul(0.61))).div(STONE_TILE);

/** Smooth plaster in its own colour. The fine sand of its picture shows from close by only. */
export const plasterSkin = (own: V3, picture: V3, cloudy: F): V3 => own.mul(cloudy).mul(luma(picture).sub(0.72).mul(0.55).add(1));

export const stoneSkin = (picture: V3, slab: V3, cloudy: F): V3 =>
  picture.mul(STONE_TONE).mul(slab.y).mul(mix(0.35, 1, slab.z)).mul(cloudy.mul(0.5).add(0.5));

/** How far plaster and stone stand out of their wall, metres. */
export const plasterHeight = (picture: V3): F => luma(picture).mul(0.0035);
export const stoneHeight = (picture: V3, slab: V3): F => luma(picture).mul(0.004).add(slab.z.mul(0.003));

/** What a picture's lightness lifts out of a surface: the view normal bent by the slope of `height`, metres. */
export const relief = (place: V3, normal: V3, height: F): V3 => {
  const [dx, dy] = [dFdx(place), dFdy(place)];
  const [r1, r2] = [dy.cross(normal), normal.cross(dx)];
  const det = dot(dx, r1);
  const slope = r1.mul(dFdx(height)).add(r2.mul(dFdy(height))).mul(mix(-1, 1, step(0, det)));
  // On a sliver of a face all of this is zero, and a normal without a length would turn its pixel black.
  return abs(det).add(1e-9).mul(normal).sub(slope).normalize();
};

/** Upright or lying laths of wood with gaps: x is the share of wood in the pixel, y its own number, z the round of its face. */
export const laths = (across: F, pitch: number, gap: number, pixel: F): V3 => {
  const at = across.div(pitch);
  const wood = covered(at, float(0), float(1 - gap), pixel.div(pitch).max(1e-4));
  const f = fract(at).div(1 - gap);
  const round = mix(1, f.mul(f.oneMinus()).mul(4).clamp(0, 1).pow(0.35), smoothstep(pitch * 0.5, pitch * 0.12, pixel));
  return vec3(clamp(wood, 0, 1), hash2(vec2(floor(at), 5)), round);
};
