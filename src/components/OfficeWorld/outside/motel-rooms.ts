import type { Node } from "three/webgpu";
import { abs, atan, clamp, cos, dot, exp, float, floor, Fn, fract, If, max, min, mix, sin, smoothstep, step, vec2, vec3 } from "three/tsl";
import type { Levels } from "../render/levels";
import { BASE_Y, LOBBY } from "./motel-layout.ts";
import { hash2 } from "./rooms";
import { skyLight } from "./sky";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type Point = readonly [x: number, y: number, z: number];

/** Rooms behind panes, drawn without geometry: the view ray goes on through the glass and lands on walls and furniture. */

/** One guest room in metres: half its width, its height, and how deep it is. */
const ROOM = { half: 1.6, tall: 2.6, deep: 3.4 } as const;
/** Heads of all windows over the floor. */
const HEAD = 2.16;

/** 1 inside a box around (x, y), with a soft edge of a centimetre. */
const inBox = (p: V2, x: F | number, y: F | number, halfX: number, halfY: number): F => {
  const d = abs(p.sub(vec2(x as number, y as number)));
  return smoothstep(halfX + 0.008, halfX - 0.008, d.x).mul(smoothstep(halfY + 0.008, halfY - 0.008, d.y));
};

/** A furnished guest room. `uv` runs over the pane, `ray` is the view: x along the wall, y up, z out of it. */
const guestRoom = Fn(([uv, ray, seed, size, distance]: [V2, V3, F, V2, F]) => {
  const rnd = (k: number): F => fract(seed.mul(k).add(k * 0.137));
  const from = vec3(uv.x.sub(0.5).mul(size.x), float(HEAD).sub(uv.y.oneMinus().mul(size.y)), 0).toVar();
  const go = vec3(ray.x.add(1e-4), ray.y.add(1e-4), max(ray.z.negate(), 0.03)).toVar();
  const toBack = float(ROOM.deep).div(go.z);
  const toSide = mix(float(-ROOM.half), ROOM.half, step(0, go.x)).sub(from.x).div(go.x);
  const toLevel = mix(float(0), ROOM.tall, step(0, go.y)).sub(from.y).div(go.y);
  const reach = min(toBack, min(toSide, toLevel)).toVar();
  const hit = from.add(go.mul(reach)).toVar();
  const onBack = step(toBack.sub(1e-3), reach).toVar();
  const onLevel = step(toLevel.sub(1e-3), reach).mul(float(1).sub(onBack));

  const paint = mix(vec3(0.72, 0.63, 0.5), mix(vec3(0.36, 0.52, 0.5), vec3(0.66, 0.42, 0.3), step(0.5, rnd(3))), step(0.42, rnd(5)));
  const lampAt = vec3(rnd(7).sub(0.5).mul(1.1), mix(1.95, 1.2, step(0.5, rnd(11))), 2.6).toVar();
  const to = hit.sub(lampAt);
  const light = float(0.1).add(float(0.7).div(dot(to, to).mul(1.1).add(0.45))).toVar();

  // The back wall: wood panels behind the head of the bed, with a lamp and a picture over it.
  const p = hit.xy.toVar();
  const board = floor(p.x.div(0.14)).toVar();
  // From afar the joints would break into dashes.
  const clear = smoothstep(26, 11, distance).toVar();
  const wood = mix(vec3(0.3, 0.17, 0.09), vec3(0.42, 0.25, 0.13), hash2(vec2(board, floor(seed.mul(50)))).sub(0.5).mul(clear).add(0.5)).mul(mix(0.98, smoothstep(0, 0.06, fract(p.x.div(0.14))).mul(0.4).add(0.6), clear));
  const wall = mix(paint, wood, step(p.y, 1.15)).toVar();
  const at = rnd(13).sub(0.5).mul(0.9).toVar();
  wall.assign(mix(wall, vec3(0.05, 0.035, 0.03), inBox(p, at, 1.72, 0.42, 0.25)));
  const art = mix(vec3(0.75, 0.7, 0.6), mix(vec3(0.1, 0.42, 0.42), vec3(0.75, 0.3, 0.12), step(0.5, rnd(23))), smoothstep(-0.02, 0.02, sin(p.x.mul(7).add(seed.mul(30))).mul(0.08).add(1.7).sub(p.y)));
  wall.assign(mix(wall, art, inBox(p, at, 1.72, 0.39, 0.22)));

  const level = mix(vec3(0.36, 0.22, 0.14).mul(sin(hit.x.mul(9)).mul(sin(hit.z.mul(9))).mul(0.12).add(1)), vec3(0.78, 0.74, 0.66), step(0, go.y));
  const color = mix(mix(paint.mul(0.85), level, onLevel), wall, onBack).toVar();

  /** Puts a box between two corners before what the ray has met. */
  const near = float(0).add(reach).toVar();
  const put = (low: V3, high: V3, top: V3, side: V3): void => {
    const a = low.sub(from).div(go);
    const b = high.sub(from).div(go);
    const [first, last] = [min(a, b).toVar(), max(a, b)];
    const start = max(first.x, max(first.y, first.z)).toVar();
    const isHit = step(start, min(last.x, min(last.y, last.z))).mul(step(0, start)).mul(step(start, near)).toVar();
    const isTop = step(max(first.x, first.z), first.y);
    const there = from.add(go.mul(start));
    const far = there.sub(lampAt);
    light.assign(mix(light, float(0.1).add(float(0.7).div(dot(far, far).mul(1.1).add(0.45))).mul(isTop.mul(0.25).add(0.8)), isHit));
    color.assign(mix(color, mix(side, top, isTop), isHit));
    near.assign(mix(near, start, isHit));
  };
  // The bed with its cover, its head, and a small table beside it.
  const cover = mix(mix(vec3(0.12, 0.44, 0.44), vec3(0.72, 0.42, 0.12), step(0.36, rnd(19))), vec3(0.66, 0.24, 0.14), step(0.7, rnd(19)));
  put(vec3(at.sub(0.75), 0, 1.45), vec3(at.add(0.75), 0.52, 3.4), cover, cover.mul(0.8));
  put(vec3(at.sub(0.68), 0.5, 2.95), vec3(at.add(0.68), 0.66, 3.35), vec3(0.8, 0.78, 0.72), vec3(0.74, 0.71, 0.66));
  put(vec3(at.add(0.88), 0, 2.95), vec3(at.add(1.3), 0.55, 3.38), vec3(0.4, 0.24, 0.13), vec3(0.3, 0.17, 0.09));
  color.mulAssign(light);

  // The lamp itself hangs or stands nearer than the wall.
  const seen = from.add(go.mul(lampAt.z.div(go.z)));
  const off = seen.sub(lampAt).xy;
  const shade = inBox(off, 0, 0, 0.15, 0.1).mul(step(lampAt.z.div(go.z), near.add(0.4)));
  color.assign(mix(color, vec3(1.55, 1.05, 0.62).mul(smoothstep(-0.16, 0.12, off.y.negate()).mul(0.7).add(0.5)), shade));
  color.addAssign(vec3(0.5, 0.3, 0.13).mul(exp(dot(off, off).mul(-7))));
  return color;
});

export type Pane = {
  levels: Levels;
  seed: F;
  /** 0 nobody in, 1 a lit room, 2 drawn curtains, 3 the light of a screen. */
  use: F;
  n: V3;
  /** Over the pane from 0 to 1, and its metres. */
  uv: V2;
  size: V2;
  ray: V3;
  distance: F;
  /** Light by day that falls on the glass and its curtains. */
  day: V3;
};

/** What a pane shows: the sky it mirrors, and the room behind it when someone is in. */
export const paneOf = ({ levels, seed, use, n, uv, size, ray: seen, distance, day }: Pane): V3 =>
  Fn(() => {
    const { clock } = weatherOf(levels);
    const across = vec3(n.z, 0, n.x.negate());
    const ray = vec3(dot(seen, across), seen.y, dot(seen, n)).toVar();
    const slant = float(1).sub(abs(ray.z)).max(0).pow(4);
    // No pane hangs quite straight.
    const lean = vec3(fract(seed.mul(13.7)).sub(0.5), fract(seed.mul(29.3)).sub(0.5), 0).mul(0.05);
    const mirror = skyLight(levels, seen.reflect(n.add(lean).normalize())).mul(mix(mix(0.3, 0.12, levels.night), 0.85, slant));
    const color = vec3(0).toVar();
    // Curtains hang at both sides; drawn ones show only their glow.
    const drawn = step(1.5, use).mul(step(use, 2.5)).toVar();
    const metres = uv.x.mul(size.x);
    const wavy = metres.add(sin(uv.y.mul(2.3).add(seed.mul(9))).mul(0.008));
    const near = smoothstep(26, 9, distance).toVar();
    const folds = sin(wavy.mul(52).add(sin(wavy.mul(19)).mul(1.4))).mul(0.5).add(0.5).mul(near).add(near.oneMinus().mul(0.5)).toVar();
    const half = size.x.mul(0.5);
    const reach = mix(fract(seed.mul(7.7)).mul(0.24).add(0.12).mul(half).add(folds.mul(0.012)), half.sub(0.004), drawn);
    const edge = half.sub(abs(metres.sub(half)));
    const cloth = smoothstep(reach.add(0.006), reach.sub(0.006), edge).toVar();
    const pick = fract(seed.mul(5.1)).toVar();
    // Linen, white, mustard, and the green of the sea.
    const linen = mix(
      mix(vec3(0.8, 0.74, 0.62), vec3(0.86, 0.85, 0.8), step(0.35, pick)),
      mix(vec3(0.72, 0.44, 0.13), vec3(0.2, 0.48, 0.47), step(0.84, pick)),
      step(0.7, pick),
    ).toVar();
    If(levels.night.greaterThan(0.001).and(use.greaterThan(0.5)), () => {
      const screen = step(2.5, use);
      const flicker = sin(clock.mul(1.7).add(seed.mul(40))).mul(0.2).add(sin(clock.mul(3.1)).mul(0.12)).add(0.75);
      const tint = mix(vec3(1, 0.7, 0.42), vec3(0.2, 0.34, 0.6).mul(flicker), screen);
      const lit = guestRoom(uv, ray, seed, size, distance).mul(tint);
      // Light through cloth: strongest around the lamp behind it.
      const spot = vec2(uv.x.sub(fract(seed.mul(17))).mul(0.8), uv.y.sub(0.62));
      const glow = linen.mul(tint).mul(folds.mul(0.4).add(0.6)).mul(exp(dot(spot, spot).mul(-3.2)).mul(0.6).add(0.2));
      color.addAssign(mix(lit, glow, cloth).mul(1.15).mul(levels.night));
    });
    If(levels.night.lessThan(0.999), () => {
      // By day the room lies in the light that its own window lets in.
      const inside = vec3(0.075, 0.074, 0.07).toVar();
      If(distance.lessThan(26), () => {
        inside.assign(mix(inside, guestRoom(uv, ray, seed, size, distance).mul(vec3(0.3, 0.31, 0.33)), near));
      });
      const shown = mix(inside, linen.mul(day).mul(0.62).mul(folds.mul(0.4).add(0.6)), cloth);
      color.addAssign(shown.mul(float(1).sub(levels.night)));
    });
    return color.add(clamp(mirror, 0, 4));
  })();

/** Globes that hang over the desk of the lobby, metres from its corner. */
const PENDANTS = [[2.7, 2.15, 2.9], [3.7, 1.95, 2.9], [4.7, 2.15, 2.9]] as const;

/**
 * The lobby behind its three walls of glass. It is one box in the world, so all sides show the same desk and seats.
 * `at` is the place on the glass, and `pixel` its metres in a pixel.
 */
export const lobbyBehind = (levels: Levels, at: V3, ray: V3, n: V3, pixel: F): V3 =>
  Fn(() => {
    const { x0, x1, z0, z1, high } = LOBBY;
    const box = vec3(x1 - x0, high, z1 - z0);
    const from = at.sub(vec3(x0, BASE_Y, z0)).toVar();
    const go = ray.add(vec3(1e-4, 1.1e-4, 1.2e-4)).toVar();
    const ends = step(vec3(0), go).mul(box).sub(from).div(go).toVar();
    const reach = min(ends.x, min(ends.y, ends.z)).max(0.001).toVar();
    const hit = from.add(go.mul(reach)).toVar();
    const onLevel = step(ends.y, reach.add(1e-4)).toVar();
    const onBack = step(ends.z, reach.add(1e-4)).mul(step(0, go.z)).mul(onLevel.oneMinus()).toVar();
    const onGlass = max(onLevel, onBack).oneMinus().toVar();

    // The back wall: pale oak in strips, a rack of keys behind the desk, and a clock like a star.
    const p = hit.xy.toVar();
    const strip = floor(p.x.div(0.09)).toVar();
    // Strips and chips thinner than two pixels fade into their mean.
    const clear = smoothstep(0.034, 0.014, pixel.div(max(abs(ray.z), 0.2))).toVar();
    const oak = mix(vec3(0.42, 0.26, 0.14), vec3(0.56, 0.37, 0.21), mix(0.5, hash2(vec2(strip, 3)), clear)).mul(mix(0.97, smoothstep(0, 0.12, fract(p.x.div(0.09))).mul(0.5).add(0.5), clear));
    const back = oak.toVar();
    const rack = p.sub(vec2(3.05, 1.35)).toVar();
    const inRack = step(0, rack.x).mul(step(rack.x, 1.3)).mul(step(0, rack.y)).mul(step(rack.y, 0.75)).toVar();
    const hole = fract(rack.div(vec2(0.1625, 0.15))).toVar();
    const isHole = step(0.1, hole.x).mul(step(0.12, hole.y)).toVar();
    const key = step(vec2(hole.x.sub(0.55), hole.y.sub(0.4)).length(), 0.2).mul(step(0.35, hash2(floor(rack.div(vec2(0.1625, 0.15))))));
    back.assign(mix(back, mix(vec3(0.3, 0.17, 0.09), mix(vec3(0.05, 0.03, 0.02), vec3(0.85, 0.55, 0.2), key), isHole), inRack));
    const star = p.sub(vec2(5.6, 1.95)).toVar();
    const turn = atan(star.y, star.x).toVar();
    const points = cos(turn.mul(12)).mul(0.5).add(0.5).max(0).pow(3).mul(0.26).add(0.12);
    back.assign(mix(back, vec3(0.86, 0.58, 0.2), smoothstep(0.012, -0.012, star.length().sub(points))));
    back.assign(mix(back, vec3(0.86, 0.84, 0.76), smoothstep(0.008, -0.008, star.length().sub(0.13))));
    back.assign(mix(back, vec3(0.05), smoothstep(0.012, 0.006, abs(star.x)).mul(step(0, star.y)).mul(step(star.y, 0.1))));
    back.assign(mix(back, vec3(0.05), smoothstep(0.012, 0.006, abs(star.y)).mul(step(0, star.x)).mul(step(star.x, 0.07))));

    const chips = mix(0.5, hash2(floor(hit.xz.mul(38))), clear).toVar();
    const tiles = hit.xz.div(0.6);
    const terrazzo = mix(vec3(0.62, 0.58, 0.5), vec3(0.2, 0.42, 0.42), step(0.5, fract(floor(tiles.x).add(floor(tiles.y)).mul(0.5)))).mul(chips.mul(0.2).add(0.88));
    const level = mix(terrazzo, vec3(0.8, 0.78, 0.72), step(0, go.y));
    const color = mix(level, back, onBack).toVar();
    const normal = mix(mix(vec3(0, -1, 0), vec3(0, 1, 0), step(go.y, 0)), vec3(0, 0, -1), onBack).toVar();
    const near = reach.toVar();
    const isThing = float(0).toVar();
    const put = (low: Point, up: Point, top: V3, side: V3): void => {
      const a = vec3(...low).sub(from).div(go);
      const b = vec3(...up).sub(from).div(go);
      const [first, last] = [min(a, b).toVar(), max(a, b)];
      const start = max(first.x, max(first.y, first.z)).toVar();
      const isHit = step(start, min(last.x, min(last.y, last.z))).mul(step(0, start)).mul(step(start, near)).toVar();
      const isTop = step(max(first.x, first.z), first.y).toVar();
      const isX = step(first.z, first.x);
      const own = mix(mix(vec3(0, 0, -1), vec3(1, 0, 0), isX).mul(float(1).sub(step(0, go).x.mul(isX).mul(2))), vec3(0, 1, 0), isTop);
      normal.assign(mix(normal, own, isHit));
      color.assign(mix(color, mix(side, top, isTop), isHit));
      near.assign(mix(near, start, isHit));
      isThing.assign(max(isThing, isHit));
    };
    // The desk with its pale top, a sofa and two chairs on a rug, a low table, a planter.
    put([2.0, 0, 3.0], [5.4, 1.0, 3.45], vec3(0.1, 0.42, 0.42), vec3(0.08, 0.36, 0.37));
    put([1.92, 1.0, 2.92], [5.48, 1.06, 3.55], vec3(0.82, 0.8, 0.74), vec3(0.7, 0.68, 0.62));
    put([6.6, 0.0, 1.0], [8.5, 0.02, 3.3], vec3(0.6, 0.24, 0.14), vec3(0.6, 0.24, 0.14));
    put([7.9, 0.12, 1.2], [8.6, 0.42, 3.2], vec3(0.75, 0.46, 0.12), vec3(0.62, 0.37, 0.09));
    put([8.45, 0.12, 1.2], [8.65, 0.82, 3.2], vec3(0.75, 0.46, 0.12), vec3(0.66, 0.4, 0.1));
    put([6.9, 0.34, 1.75], [7.5, 0.4, 2.65], vec3(0.45, 0.27, 0.14), vec3(0.34, 0.2, 0.1));
    put([0.5, 0, 3.5], [1.2, 0.5, 4.2], vec3(0.08, 0.05, 0.03), vec3(0.82, 0.8, 0.74));
    put([1.0, 0.12, 0.8], [1.65, 0.42, 1.45], vec3(0.7, 0.2, 0.11), vec3(0.6, 0.16, 0.09));
    put([0.92, 0.12, 0.8], [1.02, 0.85, 1.45], vec3(0.7, 0.2, 0.11), vec3(0.62, 0.17, 0.09));

    const there = from.add(go.mul(near)).toVar();
    const light = vec3(0.1, 0.085, 0.07).toVar();
    const dayLight = vec3(0.2, 0.21, 0.23).add(vec3(0.5, 0.46, 0.38).mul(exp(min(there.z, min(there.x, float(x1 - x0).sub(there.x))).mul(-0.7))));
    for (const lamp of PENDANTS) {
      const to = vec3(...lamp).sub(there).toVar();
      const d2 = dot(to, to).toVar();
      light.addAssign(vec3(0.62, 0.42, 0.25).mul(clamp(dot(normal, to).div(d2.sqrt()).mul(0.7).add(0.3), 0, 1)).div(d2.add(0.35)).mul(1.5));
    }
    light.addAssign(vec3(0.3, 0.2, 0.12));
    const shown = color.mul(mix(dayLight, light, levels.night)).toVar();
    // The far panes let the eye out again.
    shown.assign(mix(shown, skyLight(levels, ray).mul(0.62), onGlass.mul(isThing.oneMinus())));
    for (const [x, y, z] of PENDANTS) {
      const to = vec3(x, y, z).sub(from).toVar();
      const along = dot(to, go).div(dot(go, go)).toVar();
      const off = to.sub(go.mul(along)).length().toVar();
      const before = step(along, near).mul(step(0, along));
      const globe = smoothstep(0.17, 0.16, off).mul(before);
      shown.assign(mix(shown, mix(vec3(0.6, 0.57, 0.5), vec3(2.4, 1.7, 1.0), levels.night).mul(off.mul(off).mul(-14).add(1)), globe));
      shown.addAssign(vec3(0.5, 0.31, 0.15).mul(exp(off.mul(off).mul(-9))).mul(levels.night).mul(0.3).mul(before));
    }
    const slant = float(1).sub(abs(dot(ray, n))).max(0).pow(4);
    return shown.add(skyLight(levels, ray.reflect(n)).mul(mix(mix(0.24, 0.1, levels.night), 0.85, slant)));
  })();
