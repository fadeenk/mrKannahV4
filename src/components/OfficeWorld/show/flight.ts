import type { Texture } from "three";
import type { Node } from "three/webgpu";
import { cameraPosition, exp, float, fract, max, min, select, sin, step, texture, uniform, vec2, vec3, vec4 } from "three/tsl";
import { WATER_Y } from "../outside/lake-plan.ts";
import { FALL, SINKS } from "./jets.ts";
import { COLUMN } from "./roll.ts";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/** Where the fountains are in their roll. All water in the picture follows from these numbers. */
export function createHands() {
  return {
    /** The clock of the water, seconds. It never jumps, so nothing in the air does. */
    now: uniform(0),
    /** When the piece that plays began. What left earlier belongs to the piece before it. */
    turn: uniform(0),
    /** Seconds on the roll less seconds on the clock, for each of the two. */
    place: uniform(0),
    placeBefore: uniform(0),
    /** When the pumps of the piece before stopped. */
    stopBefore: uniform(0),
  };
}
export type Hands = ReturnType<typeof createHands>;

const BRAKE = FALL / SINKS;

/** No pump gives its full pressure all the time, so the tops stand uneven and tremble. A share of the speed, at most 1. */
function pressure(row: F, moment: F): F {
  const own = fract(sin(row.mul(913.7)).mul(43758.5453)).toVar();
  const slow = sin(moment.mul(2.3).add(own.mul(40)));
  const quick = sin(moment.mul(6.7).add(own.mul(170)));
  return own.mul(0.03).add(slow.mul(0.009)).add(quick.mul(0.007)).add(0.016).oneMinus();
}

/** What left a nozzle at `moment`: speed, lean along x and z, how much water. For the vertex stage. */
export function launched(roll: Texture, width: number, { turn, place, placeBefore, stopBefore }: Hands, row: F, moment: F): V4 {
  const isNew = step(turn, moment).toVar();
  // The figure of the last water stays as it is after the pumps stop.
  const read = select(isNew.greaterThan(0.5), moment.add(place), min(moment, stopBefore).add(placeBefore));
  const look = texture(roll, vec2(read.div(COLUMN).add(0.5).div(width), row)).level(float(0));
  return vec4(look.x.mul(pressure(row, moment)), look.yz, look.w.mul(max(isNew, step(moment, stopBefore))));
}

export type Drop = {
  /** From the nozzle, metres. */
  at: V3;
  /** Seconds of its climb, and seconds since its top. */
  climb: F;
  down: F;
  speed: V3;
};

/** `dropAt` of jets.ts for the graphics card. */
export function flight(launch: V4, age: F): Drop {
  const climb = launch.x.div(FALL).toVar();
  const up = min(age, climb).toVar();
  const down = max(age.sub(climb), 0).toVar();
  const rest = exp(down.mul(-BRAKE)).toVar();
  const slowed = rest.oneMinus().div(BRAKE).toVar();
  const y = launch.x.mul(up).sub(up.mul(up).mul(FALL / 2)).sub(down.sub(slowed).mul(SINKS));
  const aside = launch.yz.mul(launch.x).toVar();
  const gone = aside.mul(up.add(slowed));
  const rises = launch.x.sub(up.mul(FALL)).sub(rest.oneMinus().mul(SINKS));
  return { at: vec3(gone.x, y, gone.y), climb, down, speed: vec3(aside.x.mul(rest), rises, aside.y.mul(rest)) };
}

/**
 * Where the lake shows a point over the water: the eye sees it at the place where the way to its mirror image meets
 * the surface. A little nearer to the eye than the lake, so that the depth of the picture keeps them apart.
 */
export function onLake(at: V3): V3 {
  const below = vec3(at.x, float(WATER_Y * 2).sub(at.y), at.z).sub(cameraPosition).toVar();
  return cameraPosition.add(below.mul(float(WATER_Y).sub(cameraPosition.y).div(min(below.y, -0.1)).mul(0.994)));
}

/** 1 on the lake, 0 past its shore. `p` counts from the lake's middle. The same line as `shoreAt`, a little inside. */
export function withinShore(p: V2, half: number, front: number, back: number): F {
  const u = min(p.x.abs().div(half), 1).toVar();
  const near = u.mul(u).mul(17).add(front);
  const far = u.pow(4).mul(-5).add(back);
  const deep = far.sub(near).mul(0.5).mul(u.pow(7).oneMinus().max(0).pow(1 / 3)).toVar();
  return step(p.y.sub(near.add(far).mul(0.5)).abs(), deep.sub(0.3));
}
