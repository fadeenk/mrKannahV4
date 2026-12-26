import type { Node } from "three/webgpu";
import { abs, clamp, dot, exp, float, floor, fract, If, length, max, min, mix, mod, round, sin, smoothstep, step, texture, vec2, vec3 } from "three/tsl";
import { SUNLIGHT } from "./city-light";
import { TO_CITY_SUN } from "./quarter-light";
import { clear, panel, slowScreen, type Look, type Pixel } from "./quarter-pixel";
import { PANE, SHAPE } from "./quarter-writer.ts";
import { covered, hash2, roomBehind } from "./rooms";
import { hazeColor } from "./sky";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

/** Windows, doors, garage doors, vents and porches: one flat face each, with its depth worked out from the view ray. */

const WARM = vec3(1, 0.5, 0.19);
const COOL = vec3(0.74, 0.86, 1);
const SCREEN = vec3(0.34, 0.52, 1);
const CLOTH = vec3(0.7, 0.62, 0.5);
const WHITE = vec3(0.78, 0.74, 0.66);
const BRONZE = vec3(0.07, 0.055, 0.045);
/** Metres that a pane lies behind the wall, and how deep a porch goes. */
const RECESS = 0.1;
const PORCH = 1.35;

/** 1 where `d` metres is inside, with a soft edge of one pixel. */
const inside = (d: F, wide: F): F => clamp(float(0.5).sub(d.div(wide)), 0, 1);

/** What a pane mirrors by day: sky in its upper part, the sunlit houses and dark trees across from it below. */
function dayMirror({ ray, n, stain }: Pixel, up: F, own: F): V3 {
  const rise = ray.reflect(n).y.add(up.mul(0.42)).add(own.sub(0.5).mul(0.16)).add(0.12).toVar();
  const skyline = stain.r.mul(0.16).add(stain.g.mul(0.1)).sub(0.06);
  const sky = mix(vec3(0.52, 0.64, 0.8), vec3(0.09, 0.2, 0.46), smoothstep(0, 0.55, rise));
  const across = mix(vec3(0.1, 0.095, 0.075), vec3(0.3, 0.24, 0.185), smoothstep(0.45, 0.6, stain.g));
  return mix(across, sky, smoothstep(skyline.sub(0.02), skyline.add(0.03), rise));
}

export function drawOpening(px: Pixel, look: Look): void {
  const { levels, shade, p, w, at, n, ray, seed, extra, pane } = px;
  const { clock } = weatherOf(levels);
  const size = pane.xy.mul(PANE).toVar();
  const half = size.mul(0.5).toVar();
  const packed = round(pane.z.mul(65535)).toVar();
  const cols = max(mod(packed, 16), 1).toVar();
  const rows = max(mod(floor(packed.div(16)), 16), 1).toVar();
  const shape = floor(packed.div(256)).toVar();
  const is = (s: number): F => step(abs(shape.sub(s)), 0.5);
  const isPorch = is(SHAPE.porch).toVar();
  const isRound = max(is(SHAPE.arched), isPorch).toVar();
  const wide = max(w.x, w.y).toVar();
  const lit = mod(px.code, 4).toVar();
  const bronze = step(3.5, px.code).toVar();
  /** 1 where the pane is large enough on the screen to look through it. */
  const close = smoothstep(0.2, 0.08, wide).toVar();
  const { albedo, dim, atNight, byDay } = look;

  /** Metres outside the opening's outline. The arched ones end in half a circle. */
  const outline = (q: V2): F => {
    const box = max(abs(q.x).sub(half.x), abs(q.y).sub(half.y));
    const spring = half.y.sub(half.x);
    const arch = max(length(vec2(q.x, max(q.y.sub(spring), 0))).sub(half.x), q.y.add(half.y).negate());
    return mix(box, arch, isRound);
  };
  const t = vec3(n.z, 0, n.x.negate());
  const inward = max(dot(ray, n).negate(), 0.05);
  /** How far the view moves across the wall for each metre it goes in. */
  const slope = vec2(dot(ray, t), ray.y).div(inward).toVar();
  const hole = inside(outline(p), wide).toVar();

  /* The band around the hole, with a sill that throws a line of shade. */
  const isDoor = step(SHAPE.door - 0.5, shape).mul(step(shape, SHAPE.garageWithGlass + 0.5)).toVar();
  const leaf = albedo.toVar();
  albedo.assign(mix(albedo, WHITE, max(isDoor, isPorch)));
  const below = p.y.add(half.y).toVar();
  const sill = smoothstep(0.02, -0.02, below).mul(clear(0.16, w.y)).mul(isDoor.oneMinus()).mul(isPorch.oneMinus());
  albedo.mulAssign(mix(1, mix(0.62, 1.16, smoothstep(-0.13, -0.05, below)), sill));

  If(hole.greaterThan(0.001), () => {
    If(isPorch.greaterThan(0.5), () => {
      // A little room with a floor, a lamp in its ceiling and the door in its back wall.
      const side = half.x.add(0.12).mul(slope.x.sign());
      const toSide = side.sub(p.x).div(mix(slope.x, 1e-3, step(abs(slope.x), 1e-3)));
      const toFloor = half.y.negate().sub(p.y).div(min(slope.y, -1e-3));
      const depth = min(min(max(toSide, 0), max(toFloor, 0)), PORCH).toVar();
      const q = p.add(slope.mul(depth)).toVar();
      const onBack = step(PORCH - 1e-3, depth);
      const onFloor = step(toFloor.sub(1e-3), depth).mul(onBack.oneMinus());
      const foot = q.y.add(half.y).toVar();
      const door = inside(max(abs(q.x).sub(0.52), foot.sub(2.12)), wide).mul(onBack).toVar();
      const inDoor = vec2(q.x.div(1.04).add(0.5), foot.div(2.12)).toVar();
      const leafOf = leaf.mul(panel(inDoor.mul(vec2(2, 3)).fract(), w.mul(vec2(1.92, 1.41))));
      const frame = inside(max(abs(q.x).sub(0.62), foot.sub(2.22)), wide).mul(onBack);
      const wall = mix(mix(vec3(0.5, 0.4, 0.3), WHITE, frame), leafOf, door);
      const surface = mix(wall, vec3(0.42, 0.33, 0.26), onFloor).toVar();
      const to = vec3(q.x, half.y.sub(0.55).sub(q.y), depth.sub(PORCH * 0.5)).toVar();
      const lamp = float(0.9).div(dot(to, to).add(0.3));
      atNight.addAssign(surface.mul(WARM.add(vec3(0, 0.1, 0.1))).mul(lamp.mul(step(0.5, lit)).mul(1.05).add(0.02)).mul(hole));
      byDay.addAssign(surface.mul(vec3(0.5, 0.46, 0.42)).mul(mix(1, 0.42, depth.div(PORCH))).mul(hole));
      albedo.mulAssign(hole.oneMinus());
    }).Else(() => {
      const q = p.add(slope.mul(RECESS)).toVar();
      const dq = outline(q).toVar();
      const pane_ = inside(dq, wide).mul(hole).toVar();
      // The side of the hole that the view meets before the pane.
      albedo.assign(mix(albedo, albedo.mul(0.55), hole));

      // How much of the pane lies in the sun: the edge of the wall throws its shade on it.
      const sunIn = max(dot(n, TO_CITY_SUN), 0.02);
      const shadeOf = vec2(dot(TO_CITY_SUN, t), TO_CITY_SUN.y).div(sunIn).mul(RECESS).toVar();
      const sunny = inside(outline(q.add(shadeOf)), max(wide, 0.05)).toVar();
      const c = q.div(size).add(0.5).toVar();
      const own = hash2(vec2(seed.mul(931), floor(c.x.mul(cols)))).toVar();
      const slant = float(1).sub(inward).max(0).pow(4).toVar();
      const mirrorAtNight = (): V3 => {
        const bounce = ray.reflect(n);
        return hazeColor(levels, vec3(bounce.x, abs(bounce.y).mul(0.5), bounce.z)).mul(slant.mul(0.5).add(0.16)).mul(px.open);
      };

      If(isDoor.greaterThan(0.5), () => {
        const isGarage = step(SHAPE.garage - 0.5, shape).toVar();
        const hasGlass = max(is(SHAPE.garageWithGlass), is(SHAPE.doorWithGlass)).toVar();
        const grid = mix(vec2(2, 3), vec2(cols, rows), isGarage).toVar();
        const f = c.mul(grid).fract().toVar();
        const relief = panel(f, w.mul(grid).div(size)).toVar();
        // Dark lines between the boards of a garage door, where it folds.
        const fold = covered(c.y.mul(rows), float(0.06), float(1), w.y.mul(rows).div(size.y)).mul(0.5).add(0.5);
        relief.mulAssign(mix(1, fold, isGarage));
        const cell = floor(c.mul(grid)).toVar();
        const glassAt = mix(step(0.62, c.y).mul(step(abs(c.x.sub(0.5)), 0.34)), step(rows.sub(1.5), cell.y).mul(step(0.13, min(f.x, f.x.oneMinus()))).mul(step(0.2, min(f.y, f.y.oneMinus()))), isGarage).mul(hasGlass).toVar();
        const knob = smoothstep(0.075, 0.03, length(q.sub(vec2(half.x.sub(0.13), half.y.mul(-0.08))))).mul(isGarage.oneMinus()).mul(close);
        albedo.assign(mix(albedo, leaf.mul(relief).mul(mix(0.6, 1, sunny.mul(0.5).add(0.5))), pane_.mul(glassAt.oneMinus())));
        const glass = pane_.mul(glassAt).toVar();
        albedo.mulAssign(glass.oneMinus());
        atNight.addAssign(WARM.mul(step(0.5, lit).mul(0.62)).add(mirrorAtNight()).mul(glass).add(vec3(0.05, 0.04, 0.025).mul(knob)));
        byDay.addAssign(dayMirror(px, c.y.sub(0.5), own).mul(0.42).mul(glass).add(vec3(0.6, 0.5, 0.3).mul(knob)));
      })
        .ElseIf(is(SHAPE.vent).greaterThan(0.5), () => {
          const slats = covered(p.y.div(0.09), float(0.4), float(1), w.y.div(0.09)).mul(0.7).add(0.3);
          albedo.assign(mix(albedo, leaf.mul(slats).mul(0.8), hole));
        })
        .Else(() => {
          /* A window: frame and bars, then glass, then cloth, then the room. */
          const isFrosted = is(SHAPE.frosted).toVar();
          const frameColor = mix(WHITE, BRONZE, bronze);
          const rim = mix(float(0.055), 0.035, bronze).toVar();
          // Few large panes have stout frames, many small ones have thin bars.
          const bar = mix(float(0.05), 0.022, step(2.5, cols).mul(step(1.5, rows))).toVar();
          const across = bar.mul(0.5).mul(vec2(cols, rows)).div(size).toVar();
          const cw = w.mul(vec2(cols, rows)).div(size).toVar();
          const free = covered(c.x.mul(cols), across.x, across.x.oneMinus(), cw.x).mul(covered(c.y.mul(rows), across.y, across.y.oneMinus(), cw.y));
          const glass = clamp(free, 0, 1).mul(inside(dq.add(rim), wide)).mul(pane_).toVar();
          albedo.assign(mix(albedo, frameColor.mul(sunny.mul(0.45).add(0.55)), pane_));
          albedo.mulAssign(glass.oneMinus());

          // Cloth: a blind that hangs from the top, or a curtain at each side. A bathroom has clouded glass instead.
          const isDrape = step(0.55, fract(seed.mul(7.3))).toVar();
          const soft = max(wide.div(size.x), 0.02);
          const hanging = smoothstep(soft.negate(), soft, c.y.sub(float(1).sub(extra)));
          const drawn = smoothstep(soft.negate(), soft, abs(c.x.sub(0.5)).sub(float(1).sub(extra).mul(0.5)).add(extra.mul(0.04)));
          const cloth = max(mix(hanging, drawn, isDrape).mul(step(0.01, extra)), isFrosted).toVar();
          const folds = sin(q.x.mul(39)).mul(0.16).mul(clear(0.16, w.x)).mul(isDrape).add(1);
          const tone = mix(mix(vec3(1, 0.94, 0.84), vec3(0.82, 0.62, 0.45), step(0.72, fract(seed.mul(3.7)))), vec3(0.9, 0.97, 1), isFrosted).mul(folds).toVar();

          const isLit = step(0.5, lit).toVar();
          const isScreen = step(2.5, lit).toVar();
          const lamp = mix(mix(WARM.mul(mix(1.7, 1.15, fract(seed.mul(5.9)))), COOL.mul(1.05), step(1.5, lit)), SCREEN.mul(mix(0.35, 1.3, slowScreen(clock, seed))), isScreen).toVar();
          const room = vec3(1).toVar();
          If(close.greaterThan(0.01), () => {
            const into = vec3(slope.x.div(size.x.max(2.6)), slope.y.div(2.6), float(1 / 4.2));
            const behind = roomBehind(clamp(vec2(c.x, c.y.mul(0.72).add(0.2)), 0, 1), into, fract(seed.mul(11.7)), fract(seed.mul(23.1)));
            room.assign(mix(vec3(1), behind, close));
          });
          atNight.addAssign(lamp.mul(isLit).mul(mix(room, tone.mul(0.55), cloth)).add(mirrorAtNight()).mul(glass));

          const inRoom = mix(room.mul(vec3(0.05, 0.043, 0.035)), CLOTH.mul(tone).mul(sunny.mul(px.open).mul(0.42).add(0.2)), cloth);
          const mirror = dayMirror(px, c.y.sub(0.5), own).mul(mix(0.55, 0.95, slant));
          // The sun itself, in the few panes that hang right for it.
          const glint = SUNLIGHT.mul(exp(dot(ray.reflect(n.add(vec3(own.sub(0.5).mul(0.05), own.sub(0.4).mul(0.12), 0)).normalize()), TO_CITY_SUN).sub(1).mul(300))).mul(5);
          byDay.addAssign(inRoom.add(mirror).mul(sunny.mul(0.25).add(0.75)).add(glint).mul(glass));
        });
    });
  });
  // Stains under a sill and dust on everything.
  albedo.mulAssign(texture(shade.clouds, vec2(at.x.add(at.z).mul(0.21), at.y.mul(0.11))).level(float(1)).g.mul(0.16).add(0.91));
  dim.assign(mix(0.7, 1, smoothstep(0, 0.9, px.pane.y.mul(PANE).mul(0.5).sub(p.y).add(0.35))));
}
