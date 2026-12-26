import type { Node } from "three/webgpu";
import { abs, clamp, dot, exp, float, floor, Fn, fract, If, max, min, mix, sin, smoothstep, step, vec2, vec3 } from "three/tsl";
import type { Levels } from "../render/levels";
import { hash2 } from "./rooms";
import { skyLight } from "./sky";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

/** The room behind a window of the court in metres: half its width, its height, and how deep it is. */
const ROOM = { half: 1.7, tall: 2.65, deep: 2.9 } as const;

/** 1 inside a box around (x, y), with an edge as soft as the pixel. */
const inBox = (p: V2, x: F | number, y: F | number, halfX: number, halfY: number, soft: F): F => {
  const d = abs(p.sub(vec2(x as number, y as number)));
  return smoothstep(soft, soft.negate(), d.x.sub(halfX)).mul(smoothstep(soft, soft.negate(), d.y.sub(halfY)));
};

export type Pane = {
  levels: Levels;
  /** Metres from the middle of the window and over the floor of its room. */
  place: V2;
  /** Width of the window, and the heights of its foot and its top over that floor. */
  size: V3;
  /** Metres that a pixel covers. */
  pixel: F;
  seed: F;
  /** 0 nobody in, 1 a lit room, 2 lit behind drawn curtains. */
  use: F;
  n: V3;
  ray: V3;
  /** Light by day before the window. */
  daylight: V3;
};

/** What a pane shows, without geometry: the view ray goes on through the glass into a furnished room. */
export const courtPane = ({ levels, place, size, pixel, seed, use, n, ray, daylight }: Pane): V3 =>
  Fn(() => {
    const rnd = (k: number): F => fract(seed.mul(k).add(k * 0.137));
    const right = vec3(n.z, 0, n.x.negate());
    const go = vec3(dot(ray, right).add(1e-4), ray.y.add(1e-4), max(dot(ray, n).negate(), 0.03)).toVar();
    const toBack = float(ROOM.deep).div(go.z);
    const toSide = mix(float(-ROOM.half), ROOM.half, step(0, go.x)).sub(place.x).div(go.x);
    const toLevel = mix(float(0), ROOM.tall, step(0, go.y)).sub(place.y).div(go.y);
    const reach = min(toBack, min(toSide, toLevel)).max(0).toVar();
    const hit = vec3(place, 0).add(go.mul(reach)).toVar();
    const onBack = step(toBack.sub(1e-3), reach).toVar();
    const onLevel = step(toLevel.sub(1e-3), reach).mul(onBack.oneMinus()).toVar();
    const soft = pixel.mul(reach.mul(0.3).add(1)).max(0.004).toVar();

    const paint = mix(vec3(0.72, 0.63, 0.5), mix(vec3(0.62, 0.4, 0.24), vec3(0.6, 0.36, 0.27), step(0.5, rnd(3))), step(0.42, rnd(5)));
    const p = hit.xy.toVar();
    const side = mix(-1, 1, step(0.5, rnd(13)));
    // Against the back wall: a shelf of books on one side, a picture over a sofa on the other.
    const shelf = inBox(p, side.mul(0.95), 1.15, 0.52, 1.15, soft).mul(step(rnd(17), 0.75)).toVar();
    const row = fract(p.y.div(0.33)).toVar();
    const book = vec2(floor(p.x.mul(31)), floor(p.y.div(0.33))).toVar();
    const h = hash2(book.add(floor(seed.mul(50)))).toVar();
    const cover = mix(vec3(0.5, 0.16, 0.1), mix(vec3(0.12, 0.2, 0.26), vec3(0.62, 0.55, 0.42), step(0.55, h)), step(0.28, h));
    const books = mix(vec3(0.045, 0.03, 0.02), cover, step(0.09, row).mul(step(row, h.mul(0.3).add(0.55))).mul(step(0.12, hash2(book.add(3)))));
    const shelves = mix(mix(books, vec3(0.3, 0.19, 0.11), step(row, 0.07)), vec3(0.17, 0.11, 0.07), smoothstep(0.012, 0.035, soft));
    const wall = mix(paint, shelves, shelf).toVar();
    const at = side.mul(-0.55);
    const art = mix(vec3(0.75, 0.7, 0.6), vec3(0.18, 0.3, 0.33), smoothstep(-0.03, 0.03, sin(p.x.mul(6).add(seed.mul(30))).mul(0.09).add(1.6).sub(p.y)));
    wall.assign(mix(mix(wall, vec3(0.05, 0.035, 0.03), inBox(p, at, 1.62, 0.33, 0.25, soft)), art, inBox(p, at, 1.62, 0.3, 0.22, soft)));
    wall.assign(mix(wall, mix(vec3(0.16, 0.2, 0.2), vec3(0.3, 0.17, 0.1), step(0.5, rnd(19))), inBox(p, at, 0.4, 0.8, 0.42, soft)));
    // Clay tiles on the floor, dark beams under a white ceiling.
    const beams = smoothstep(0.36, 0.4, abs(fract(hit.x.mul(1.6)).sub(0.5))).mul(0.6).oneMinus();
    const level = mix(vec3(0.4, 0.19, 0.1), vec3(0.72, 0.64, 0.52).mul(beams), step(0, go.y));
    const color = mix(mix(paint.mul(0.85), level, onLevel), wall, onBack).toVar();

    const lampAt = vec3(rnd(7).sub(0.5).mul(1.1), mix(1.95, 1.3, step(0.6, rnd(11))), 1.75).toVar();
    const seen = vec3(place, 0).add(go.mul(lampAt.z.div(go.z)));
    const off = seen.sub(lampAt).xy.toVar();
    const shade = inBox(off, 0, 0, 0.15, 0.1, soft).toVar();

    // Curtains hang at both sides; drawn ones show only their glow.
    const uv = vec2(place.x.div(size.x.max(0.1)).add(0.5), place.y.sub(size.y).div(size.z.sub(size.y).max(0.1))).toVar();
    const drawn = step(1.5, use);
    const wavy = place.x.add(sin(uv.y.mul(2.3).add(seed.mul(9))).mul(0.008));
    const folds = mix(sin(wavy.mul(66).add(sin(wavy.mul(25)).mul(1.4))).mul(0.5).add(0.5), 0.5, smoothstep(0.015, 0.04, pixel)).toVar();
    const open = mix(fract(seed.mul(7.7)).mul(0.13).add(0.1).add(folds.mul(0.012)), 0.51, drawn);
    const edge = float(0.5).sub(abs(uv.x.sub(0.5)));
    const thin = pixel.div(size.x.max(0.1)).max(0.004);
    const cloth = smoothstep(open.add(thin), open.sub(thin), edge).toVar();
    const linen = mix(vec3(0.62, 0.52, 0.38), mix(vec3(0.46, 0.27, 0.19), vec3(0.36, 0.4, 0.31), step(0.5, fract(seed.mul(3.3)))), step(0.55, fract(seed.mul(5.1)))).toVar();

    const out = vec3(0).toVar();
    If(levels.night.greaterThan(0.001), () => {
      const to = hit.sub(lampAt);
      const light = float(0.12).add(float(0.66).div(dot(to, to).mul(1.25).add(0.45)));
      const tint = vec3(1, 0.68, 0.38);
      const lit = mix(color.mul(light), vec3(1.55, 1.05, 0.62), shade).add(vec3(0.5, 0.3, 0.13).mul(exp(dot(off, off).mul(-7)))).mul(tint);
      // Light through cloth: strongest around the lamp behind it.
      const spot = vec2(uv.x.sub(fract(seed.mul(17))).mul(0.8), uv.y.sub(0.62));
      const glow = linen.mul(tint).mul(folds.mul(0.5).add(0.5)).mul(exp(dot(spot, spot).mul(-3.2)).mul(0.7).add(0.2));
      const dark = mix(color, linen, cloth).mul(vec3(0.012, 0.012, 0.018));
      out.addAssign(mix(dark, mix(lit, glow, cloth).mul(1.35), step(0.5, use)).mul(levels.night));
    });
    If(levels.night.lessThan(0.999), () => {
      // Daylight falls in on the floor before the glass and is weak in the depth of the room.
      const falls = exp(hit.z.mul(-0.7)).mul(mix(0.2, 0.42, onLevel.mul(step(go.y, 0)))).add(0.04);
      const curtain = linen.mul(folds.mul(0.35).add(0.6)).mul(0.6);
      out.addAssign(mix(color.mul(falls), curtain, cloth).mul(daylight).mul(levels.night.oneMinus()));
    });
    const slant = float(1).sub(abs(dot(ray, n))).max(0).pow(4);
    const mirror = skyLight(levels, ray.reflect(n)).mul(mix(0.09, 0.8, slant));
    return out.mul(slant.mul(0.7).oneMinus()).add(clamp(mirror, 0, 4));
  })();
