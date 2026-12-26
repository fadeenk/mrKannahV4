import type { Node } from "three/webgpu";
import { abs, clamp, dot, exp, float, floor, Fn, fract, max, mix, smoothstep, step, vec2, vec3 } from "three/tsl";
import { LAMP_INNER, LAMP_OUTER, type Levels } from "../render/levels";
import { lampOn } from "./balcony-light";
import { BASE_Y, CANOPY, FAR_WING, ROOM, SHINES, SIDE_WING, STOREY, TALL } from "./motel-layout.ts";
import { hash2 } from "./rooms";
import { hazeColor } from "./sky";

type F = Node<"float">;
type V3 = Node<"vec3">;
type Point = readonly [x: number, y: number, z: number];

/** The lamps that light the court at night, and what wet ground and water mirror of the house. */

/** Neon along an edge, or a row of lamps, as one line. `power` is its light at a distance of one metre. */
type Line = { from: Point; to: Point; color: Point; power: number };
const EAVES = BASE_Y + 2 * STOREY;
export const NEON_LINES: readonly Line[] = [
  { from: [FAR_WING.x0, EAVES + 0.45, FAR_WING.front - 2.7], to: [FAR_WING.x1, EAVES + 0.45, FAR_WING.front - 2.7], color: [1, 0.25, 0.13], power: 0.3 },
  { from: [SIDE_WING.front - 2.75, EAVES + 1, SIDE_WING.z0], to: [SIDE_WING.front - 2.75, EAVES + 1, SIDE_WING.z1], color: [0.08, 0.85, 0.8], power: 0.22 },
  { from: [CANOPY.x0, BASE_Y + 3.7, CANOPY.z0 - 0.3], to: [CANOPY.x1, BASE_Y + 3.7, CANOPY.z0 - 0.3], color: [0.08, 0.85, 0.8], power: 0.24 },
];
/** The lamps at the doors, for the ground before them: each wall has its own lamp. */
export const DOOR_LINES: readonly Line[] = [
  { from: [FAR_WING.x0, BASE_Y + 2, FAR_WING.front - 0.4], to: [FAR_WING.x1, BASE_Y + 2, FAR_WING.front - 0.4], color: [1, 0.68, 0.4], power: 0.3 },
  { from: [SIDE_WING.front - 0.4, BASE_Y + 2, SIDE_WING.z0], to: [SIDE_WING.front - 0.4, BASE_Y + 2, SIDE_WING.z1], color: [1, 0.68, 0.4], power: 0.3 },
];

export const linesOn = (lines: readonly Line[], at: V3, n: V3): V3 =>
  Fn(() => {
    const sum = vec3(0).toVar();
    for (const { from, to, color, power } of lines) {
      const [a, along] = [vec3(...from), to.map((v, k) => v - from[k]) as [number, number, number]];
      const square = along.reduce((s, v) => s + v * v, 0);
      const t = clamp(dot(at.sub(a), vec3(...along)).div(square), 0, 1);
      const way = a.add(vec3(...along).mul(t)).sub(at).toVar();
      const far = max(way.length(), 0.05).toVar();
      sum.addAssign(vec3(...color).mul(clamp(dot(n, way).div(far).add(0.1).div(1.1), 0, 1)).mul(power).div(far.mul(far.mul(0.13).add(1)).add(0.15)));
    }
    return sum;
  })();

/** Light of the garden lamps, the canopy, the sign and the pool. */
export const shinesOn = (at: V3, n: V3): V3 =>
  Fn(() => {
    const sum = vec3(0).toVar();
    for (const { at: from, color, watts, size } of SHINES) sum.addAssign(vec3(...color).mul(lampOn(at, n, vec3(...from), watts, size)));
    return sum;
  })();

/** A front of rooms as a mirror shows it. `u` counts rooms, `y` metres over the lower floor. */
const front = (levels: Levels, u: F, y: F, shift: number, neon: V3): V3 =>
  Fn(() => {
    const room = floor(u);
    const x = fract(u).mul(ROOM.wide).toVar();
    const up = fract(y.div(STOREY)).mul(STOREY).toVar();
    const level = floor(y.div(STOREY)).toVar();
    const soft = (v: F, a: number, b: number): F => smoothstep(a - 0.12, a + 0.12, v).mul(smoothstep(b + 0.12, b - 0.12, v));
    const pick = fract(room.add(level.mul(3)).add(shift).mul(0.375)).toVar();
    const door = mix(mix(vec3(0.02, 0.26, 0.27), vec3(0.75, 0.36, 0.05), step(0.3, pick)), vec3(0.68, 0.1, 0.05), step(0.6, pick));
    const isDoor = soft(x, 0.52, 1.44).mul(soft(up, 0.1, 2.12));
    const isPane = soft(x, 2.08, 3.06).mul(soft(up, 0.78, 2.14));
    const isSlab = step(2.6, up);
    const isPanel = soft(up, 0.12, 0.95).mul(step(0.5, level));
    const lamp = vec2(x.sub(1.72), up.sub(2)).length();
    const wall = mix(mix(vec3(0.55, 0.5, 0.42), door, isDoor), vec3(0.5, 0.56, 0.52), max(isPanel, isSlab));
    const lit = exp(lamp.mul(lamp).mul(-0.9)).mul(0.62).add(0.12);
    const pane = vec3(1, 0.6, 0.3).mul(step(0.4, hash2(vec2(room, level.add(shift)))).mul(0.6).add(0.06));
    const night = mix(wall.mul(vec3(1, 0.7, 0.44)).mul(lit), pane, isPane).add(vec3(2.4, 1.5, 0.8).mul(exp(lamp.mul(lamp).mul(-60)))).add(neon);
    const day = mix(wall.mul(vec3(0.62, 0.62, 0.62)), vec3(0.16, 0.2, 0.24), isPane);
    return mix(day, night, levels.night);
  })();

/** What someone sees who looks from the court along `dir`, for water and wet ground: the two wings, the tall part, and the sky. */
export const courtMirror = (levels: Levels, from: V3, dir: V3): V3 =>
  Fn(() => {
    const up = vec3(dir.x, max(abs(dir.y), 0.02), dir.z).toVar();
    const color = hazeColor(levels, up).toVar();
    const inside = (v: F, a: number, b: number): F => smoothstep(a - 0.2, a + 0.2, v).mul(smoothstep(b + 0.2, b - 0.2, v));

    const toTall = float(TALL.z0).sub(from.z).div(max(up.z, 0.02)).toVar();
    const tall = from.add(up.mul(toTall)).sub(vec3(0, BASE_Y, 0)).toVar();
    const isTall = inside(tall.x, TALL.x0, TALL.x1).mul(inside(tall.y, 0, 4 * STOREY)).mul(step(0.05, toTall));
    color.assign(mix(color, front(levels, tall.x.div(4.1), tall.y, 2, vec3(0)), isTall));

    const toFar = float(FAR_WING.front).sub(from.z).div(max(up.z, 0.02)).toVar();
    const far = from.add(up.mul(toFar)).sub(vec3(0, BASE_Y, 0)).toVar();
    const u = float(FAR_WING.x1).sub(far.x).div(ROOM.wide).toVar();
    const zigzag = abs(far.y.sub(2 * STOREY + 0.05).sub(abs(fract(u).sub(0.5)).mul(-1.7).add(0.85))).toVar();
    const coral = vec3(2.2, 0.5, 0.28).mul(smoothstep(0.2, 0.04, zigzag));
    const isFar = inside(far.x, FAR_WING.x0, FAR_WING.x1).mul(inside(far.y, 0, 2 * STOREY + 0.95)).mul(step(0.05, toFar));
    color.assign(mix(color, front(levels, u, far.y, 0, coral), isFar));

    const toSide = float(SIDE_WING.front).sub(from.x).div(max(up.x, 0.02)).toVar();
    const side = from.add(up.mul(toSide)).sub(vec3(0, BASE_Y, 0)).toVar();
    const teal = vec3(0.2, 1.8, 1.65).mul(smoothstep(0.16, 0.04, abs(side.y.sub(2 * STOREY + 1))));
    const isSide = inside(side.z, SIDE_WING.z0, SIDE_WING.z1).mul(inside(side.y, 0, 2 * STOREY + 1.1)).mul(step(0.05, toSide));
    color.assign(mix(color, front(levels, side.z.sub(SIDE_WING.z0).div(ROOM.wide), side.y, 3, teal), isSide));
    return color;
  })();

/** Mirror images of the lamps. `tight` is how sharp the surface keeps them. */
export const lampGlints = (from: V3, dir: V3, tight: F): V3 =>
  Fn(() => {
    const sum = vec3(0).toVar();
    // The last lamp lies in the pool, whose water shows it by itself.
    for (const { at, color, watts } of SHINES.slice(0, -1)) {
      const way = vec3(...at).sub(from).toVar();
      const far = max(way.length(), 0.3).toVar();
      sum.addAssign(vec3(...color).mul(exp(dot(way.div(far), dir).sub(1).mul(tight))).mul(watts * 0.055).div(far.add(1.5)));
    }
    return sum;
  })();

/** The drone's own lamp on a surface at `at` that looks along `n`. */
export const headlightOn = ({ lampPosition, lampDirection, lampColor, lampPower }: Levels, at: V3, n: V3): V3 =>
  Fn(() => {
    const to = lampPosition.sub(at).toVar();
    const d2 = max(dot(to, to), 0.0004).toVar();
    const way = to.div(d2.sqrt()).toVar();
    const cone = smoothstep(Math.cos(LAMP_OUTER), Math.cos(LAMP_INNER), dot(way, lampDirection).negate());
    return lampColor.mul(lampPower).mul(cone).mul(max(dot(n, way), 0)).div(d2).mul(smoothstep(36, 16, d2));
  })();
