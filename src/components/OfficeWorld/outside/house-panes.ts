import type { Node } from "three/webgpu";
import { abs, attribute, cameraPosition, clamp, dFdx, dFdy, dot, exp, float, floor, Fn, fract, If, max, min, mix, positionWorld, sin, smoothstep, step, vec2, vec3 } from "three/tsl";
import type { Levels } from "../render/levels";
import { ROOM_BYTE } from "./house-writer.ts";
import { hash2 } from "./rooms";
import { skyLight } from "./sky";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

/** 1 inside a box around (x, y), with an edge as soft as the pixel. */
const inBox = (p: V2, x: F | number, y: F | number, halfX: F | number, halfY: F | number, soft: F): F => {
  const d = abs(p.sub(vec2(x as number, y as number)));
  return smoothstep(soft, soft.negate(), d.x.sub(halfX as number)).mul(smoothstep(soft, soft.negate(), d.y.sub(halfY as number)));
};

type Pane = {
  levels: Levels;
  seed: F;
  /** 0 nobody in, 1 a lit room, 2 lit behind curtains, 3 a screen's light, 4 the hall. */
  use: F;
  normal: V3;
  /** Share of the sun or the moon that reaches the pane. */
  sunny: F;
};

/**
 * What a pane of the house shows, without geometry: the view ray goes on through the glass into a furnished room.
 * By day the light falls in through the window, at night a lamp hangs in the room.
 */
export const housePane = ({ levels, seed, use, normal: n, sunny }: Pane): V3 =>
  Fn(() => {
    const at = attribute<"vec2">("cell", "vec2").toVar();
    const size = attribute<"vec4">("tone", "vec4").rgb.mul(255 * ROOM_BYTE).toVar();
    const { x: half, y: tall, z: deep } = size;
    const pixel = max(abs(dFdx(at)).add(abs(dFdy(at))).x, 0.002).toVar();
    const rnd = (k: number): F => fract(seed.mul(k).add(k * 0.137));
    const ray = positionWorld.sub(cameraPosition).normalize().toVar();
    const right = vec3(n.z, 0, n.x.negate());
    const go = vec3(dot(ray, right).add(1e-4), ray.y.add(1e-4), max(dot(ray, n).negate(), 0.03)).toVar();
    const isHall = step(3.5, use).toVar();

    const toBack = deep.div(go.z).toVar();
    const toSide = mix(half.negate(), half, step(0, go.x)).sub(at.x).div(go.x);
    const toLevel = mix(float(0), tall, step(0, go.y)).sub(at.y).div(go.y);
    const reach = min(toBack, min(toSide, toLevel)).max(0).toVar();
    const hit = vec3(at, 0).add(go.mul(reach)).toVar();
    const onBack = step(toBack.sub(1e-3), reach).toVar();
    const onLevel = step(toLevel.sub(1e-3), reach).mul(onBack.oneMinus()).toVar();
    const soft = pixel.mul(reach.mul(0.25).add(1)).toVar();

    // White walls, and one in a colour of the desert.
    const white = vec3(0.7, 0.63, 0.53);
    const accent = mix(mix(vec3(0.5, 0.21, 0.11), vec3(0.2, 0.27, 0.22), step(0.4, rnd(5))), vec3(0.56, 0.38, 0.19), step(0.7, rnd(5)));
    const p = hit.xy.toVar();
    const wall = mix(white, accent, step(0.45, rnd(3))).toVar();
    const side = mix(-1, 1, step(0.5, rnd(13)));
    // Against the back wall: a shelf with books, or a kitchen, and a picture over a sofa.
    const shelfAt = side.mul(half.mul(0.58)).toVar();
    const cook = step(0.62, rnd(17)).toVar();
    const shelf = inBox(p, shelfAt, 1.12, half.mul(0.34), 1.12, soft).toVar();
    const row = fract(p.y.div(0.36));
    const book = vec2(floor(p.x.mul(24)), floor(p.y.div(0.36))).toVar();
    const h = hash2(book.add(floor(seed.mul(50)))).toVar();
    const cover = mix(vec3(0.4, 0.15, 0.09), mix(vec3(0.13, 0.2, 0.22), vec3(0.6, 0.52, 0.4), step(0.5, h)), step(0.25, h));
    const books = mix(vec3(0.05, 0.034, 0.024), cover, step(0.08, row).mul(step(row, h.mul(0.35).add(0.5))).mul(step(0.2, hash2(book.add(3)))));
    const far = smoothstep(0.012, 0.04, soft);
    const shelves = mix(books, vec3(0.2, 0.15, 0.1), far);
    const cupboard = mix(vec3(0.42, 0.24, 0.13), vec3(0.62, 0.55, 0.45), step(1.35, p.y));
    const kitchen = mix(cupboard, vec3(0.75, 0.68, 0.56), inBox(p, shelfAt, 1.14, half, 0.21, soft));
    wall.assign(mix(wall, mix(shelves, kitchen, cook), shelf));
    const sofaAt = side.mul(half.mul(-0.36)).toVar();
    const frame = inBox(p, sofaAt, 1.66, 0.56, 0.4, soft);
    const sheet = inBox(p, sofaAt, 1.66, 0.52, 0.36, soft);
    const dune = sin(p.x.mul(4.4).add(seed.mul(30))).mul(0.1).add(1.62);
    const art = mix(mix(vec3(0.72, 0.48, 0.28), vec3(0.52, 0.2, 0.1), step(p.y, dune.sub(0.16))), vec3(0.82, 0.74, 0.6), step(dune, p.y));
    const sun = smoothstep(0.1, 0.09, p.sub(vec2(sofaAt.add(0.2), 1.83)).length());
    wall.assign(mix(mix(wall, vec3(0.05, 0.036, 0.028), frame), mix(art, vec3(0.75, 0.26, 0.1), sun), sheet));
    const sofa = max(inBox(p, sofaAt, 0.3, 0.95, 0.3, soft), inBox(p, sofaAt, 0.55, 0.88, 0.22, soft));
    wall.assign(mix(wall, mix(vec3(0.42, 0.36, 0.28), vec3(0.3, 0.13, 0.07), step(0.55, rnd(19))), sofa));
    // The hall: a wall of slats behind a long desk.
    const lath = mix(0.55, 1, smoothstep(0.2, 0.3, abs(fract(p.x.mul(7)).sub(0.5))));
    const hallWall = mix(vec3(0.42, 0.24, 0.12).mul(mix(lath, float(0.8), far)), vec3(0.75, 0.64, 0.48), inBox(p, 0, 0.55, 1.4, 0.55, soft));
    wall.assign(mix(wall, hallWall, isHall));

    const rug = inBox(hit.xz, sofaAt, deep.mul(0.62), 1.15, 0.8, soft);
    const boards = mix(vec3(0.4, 0.25, 0.14), vec3(0.62, 0.52, 0.4), rug);
    const level = mix(mix(boards, vec3(0.6, 0.5, 0.38), isHall), vec3(0.8, 0.75, 0.66), step(0, go.y));
    const flank = white.mul(mix(1, 0.4, inBox(hit.zy, deep.mul(0.6), 1.05, 0.42, 1.05, soft)));
    const color = mix(mix(flank, level, onLevel), wall, onBack).toVar();

    const lampAt = vec3(rnd(7).sub(0.5).mul(half), tall.mul(0.74), deep.mul(0.55)).toVar();
    const seen = vec3(at, 0).add(go.mul(lampAt.z.div(go.z)));
    const off = seen.sub(lampAt).xy.toVar();

    // Linen at both sides; drawn, it shows only the light behind it.
    const drawn = step(1.5, use).mul(step(use, 2.5)).toVar();
    const wavy = at.x.add(sin(at.y.mul(2.3).add(seed.mul(9))).mul(0.012));
    const folds = mix(sin(wavy.mul(52).add(sin(wavy.mul(19)).mul(1.4))).mul(0.5).add(0.5), 0.5, smoothstep(0.02, 0.05, pixel)).toVar();
    const edge = half.sub(0.45).sub(abs(at.x)).toVar();
    const open = mix(fract(seed.mul(7.7)).mul(0.4).add(0.12).add(folds.mul(0.02)), 9, drawn);
    const cloth = smoothstep(pixel, pixel.negate(), edge.sub(open)).mul(isHall.oneMinus()).toVar();
    const linen = mix(vec3(0.66, 0.6, 0.5), vec3(0.56, 0.44, 0.31), step(0.6, fract(seed.mul(5.1)))).mul(folds.mul(0.32).add(0.68)).toVar();

    const out = vec3(0).toVar();
    If(levels.night.greaterThan(0.001), () => {
      const screen = step(2.5, use).mul(step(use, 3.5));
      const flicker = sin(weatherOf(levels).clock.mul(1.7).add(seed.mul(40))).mul(0.18).add(0.82);
      const tint = mix(mix(vec3(1, 0.66, 0.36), vec3(1, 0.76, 0.5), rnd(23)), vec3(0.2, 0.32, 0.55).mul(flicker), screen);
      const to = hit.sub(lampAt);
      const light = float(0.95).div(dot(to, to).mul(0.8).add(0.7)).add(0.2);
      const shade = inBox(off, 0, 0, 0.19, 0.13, soft).mul(screen.oneMinus());
      const lit = mix(color.mul(light), vec3(1.7, 1.25, 0.8), shade).add(vec3(0.4, 0.27, 0.13).mul(exp(dot(off, off).mul(-6))));
      const spot = vec2(at.x.sub(lampAt.x).mul(0.7), at.y.sub(1.5).mul(0.8));
      const glow = linen.mul(exp(dot(spot, spot).mul(-0.9)).mul(0.75).add(0.28));
      const on = step(0.5, use);
      // A dark room still has the light of the street in it.
      const dim = mix(color, linen, cloth).mul(vec3(0.014, 0.014, 0.02));
      out.addAssign(mix(dim, mix(lit, glow, cloth).mul(tint).mul(mix(0.92, 1.25, isHall)), on).mul(levels.night));
    });
    If(levels.night.lessThan(0.999), () => {
      // Daylight that falls in: strong on the floor before the glass, weak in the depth of the room.
      const falls = exp(hit.z.mul(-0.5)).mul(mix(0.36, 0.62, onLevel.mul(step(go.y, 0)))).add(0.05);
      const patch = onLevel.mul(step(go.y, 0)).mul(smoothstep(1.5, 1.2, hit.z)).mul(sunny).mul(0.5);
      const inside = color.mul(vec3(0.86, 0.9, 0.94)).mul(falls.add(patch));
      const cooked = vec3(1, 0.7, 0.42).mul(inBox(off, 0, 0, 0.19, 0.13, soft)).mul(0.25);
      const curtain = linen.mul(mix(0.32, 1.25, sunny));
      out.addAssign(mix(inside.add(cooked), curtain, cloth).mul(levels.night.oneMinus()));
    });

    const slant = float(1).sub(abs(dot(ray, n))).max(0).pow(4);
    const mirror = skyLight(levels, ray.reflect(n)).mul(mix(0.085, 0.8, slant));
    return out.mul(slant.mul(0.7).oneMinus()).add(clamp(mirror, 0, 4));
  })();
