import { Box3, MathUtils, Ray, Vector3 } from "three";
import { AIRSPACE } from "../../../data/office-world.ts";
import { FLOOR_Y, RAIL, SLAB } from "../outside/balcony-layout.ts";
import { OPEN_AIR } from "../outside/sites.ts";
import type { Drone } from "./drone.ts";
import type { Solids } from "./solids.ts";

/**
 * The boxes of air where the drone may be: the room, the open window, the air over the balcony, and the open air over
 * the quarter. The walls stop the drone; this catches what slips through them, and ends the flight softly over the city.
 */
const boxes = [...AIRSPACE, ...OPEN_AIR].map(({ min, max }) => new Box3(new Vector3(...min), new Vector3(...max)));
/** The air around the balcony: the way home and the edges of the air are measured from it. */
const HOME = boxes[2];
/** The balcony itself, from its floor to its roof and out to its rail: here the drone flies as in the room. */
const BALCONY = new Box3(new Vector3(RAIL.x0, FLOOR_Y, 0), new Vector3(RAIL.x1, SLAB.y0, RAIL.z));
/** Under this height only the two sites have air: the street belongs to cars and people. */
const OVER_STREET = OPEN_AIR[0].min[1];
const LOW = boxes.slice(AIRSPACE.length).filter(({ min }) => min.y < OVER_STREET);

/** Metres of free air over which the drone gets from its indoor speed to its highest one. */
const STARTS = 1;
const FULL = 8;
/** Times the speed of the room, far from everything. */
export const MOST_STRETCH = 4.5;
/**
 * The free air counts at a place this far ahead of the drone, in seconds of its flight and metres at most, and never
 * past the middle of the way to the next wall: what it leaves behind holds it back less than what it flies to.
 */
const LOOK = { seconds: 3, most: 4 } as const;
/** How far it looks for that wall, metres. On each metre to it the most stretch falls by STOPS: only that slows it before a pole. */
const SIGHT = 10;
const STOPS = 0.35;

/** How fast the stretch grows and goes down, 1/s. After a flight of the autopilot it is far over the most. */
const GROW = 5;
const SHRINK = 6;

/** The brake before the edge of the air, m/s², and the last bit, where the speed falls with the way that is left, 1/s. */
const BRAKE = 5;
const CLOSE = 2.5;
/** Over the border of a site the ground of the air is four metres higher: a dive or a flight toward it brakes this much before, m/s². */
const AHEAD = 9;
/** The edge never pulls harder than this, m/s². */
const HARDEST = 12;
/** A drone this little outside still flies along the edge, metres. */
const SLACK = 0.03;
/** A flight against the side of a site rises with this share of the speed that the side takes, over the pavement. */
const RISE = 0.8;
/** It comes out this much over the lowest air of the street, metres. */
const CLEAR = 0.3;
/** The edges fade in over the first metres from the balcony's air, where nothing may change. */
const FADE = 1.5;

const AXES = ["x", "y", "z"] as const;
type Axis = (typeof AXES)[number];

const inside = new Vector3();
const best = new Vector3();
const way = new Vector3();
const spot = new Vector3();
const ray = new Ray();

/** Moves a point that left the airspace back to its edge. Returns whether it had to. */
export function confine(point: Vector3): boolean {
  let nearest = Infinity;
  for (const box of boxes) {
    const away = box.clampPoint(point, inside).distanceToSquared(point);
    if (away === 0) return false;
    if (away < nearest) {
      nearest = away;
      best.copy(inside);
    }
  }
  point.copy(best);
  return true;
}

/** Whether a point is outdoors, past the plane of the window glass. */
export function outdoors(point: Vector3): boolean {
  return point.z > 0.1;
}

/** Metres from the air over the balcony, 0 in it and in the room. */
export function fromHome(point: Vector3): number {
  return outdoors(point) ? HOME.distanceToPoint(point) : 0;
}

/** Whether the air goes on all the way between two points. */
export function inAir(a: Vector3, b: Vector3): boolean {
  let done = 0;
  for (let grew = true; grew && done < 1; ) {
    grew = false;
    for (const { min, max } of boxes) {
      let [from, to] = [0, 1];
      for (const axis of AXES) {
        const [start, along] = [a[axis], b[axis] - a[axis]];
        if (Math.abs(along) < 1e-9) {
          if (start < min[axis] || start > max[axis]) to = -1;
          continue;
        }
        const [t0, t1] = [(min[axis] - start) / along, (max[axis] - start) / along];
        from = Math.max(from, Math.min(t0, t1));
        to = Math.min(to, Math.max(t0, t1));
      }
      if (from > done + 1e-9 || to <= done) continue;
      done = to;
      grew = true;
    }
  }
  return done >= 1;
}

/** Metres that a point can go along an axis before the air ends, from one box into the next. */
function runway(point: Vector3, axis: Axis, way: number): number {
  let end = point[axis];
  for (let grew = true; grew; ) {
    grew = false;
    for (const { min, max } of boxes) {
      if (end < min[axis] || end > max[axis]) continue;
      if (AXES.some((other) => other !== axis && (point[other] < min[other] - SLACK || point[other] > max[other] + SLACK))) continue;
      const to = way > 0 ? max[axis] : min[axis];
      if ((to - end) * way <= 0) continue;
      end = to;
      grew = true;
    }
  }
  return Math.abs(end - point[axis]);
}

/** Seconds of the flight along an axis to the side of a box: forever, when it does not move that way. */
function toSide({ min, max }: Box3, point: Vector3, velocity: Vector3, axis: Axis): number {
  const speed = velocity[axis];
  return speed === 0 ? Infinity : ((speed > 0 ? max[axis] : min[axis]) - point[axis]) / speed;
}

/** The highest speed toward an edge that is `left` metres away: a steady brake that ends as softly as it can. */
function speedToEdge(left: number): number {
  const last = BRAKE / CLOSE ** 2;
  return left < last ? left * CLOSE : Math.sqrt(2 * BRAKE * (left - last / 2));
}

/** Slows the speed that the pilot asks for. Against the side of a site it goes up and over. */
export function askAtEdge(point: Vector3, wanted: Vector3): void {
  const lift = Math.min(slowAtEdge(point, wanted) * RISE, speedToEdge(Math.max(0, OVER_STREET + CLEAR - point.y)));
  if (lift > wanted.y) wanted.y = Math.min(lift, wanted.y + 2 * lift);
}

/**
 * Takes from a speed what would carry the drone out of the open air, so that it slows down and slides along the edge.
 * Nothing changes in the room and in the balcony's air. Returns the speed that a side took.
 */
export function slowAtEdge(point: Vector3, velocity: Vector3, dt = Infinity): number {
  const away = fromHome(point);
  if (away === 0) return 0;
  const loose = 1 / Math.max(1e-3, Math.min(1, away / FADE)) - 1;
  let taken = 0;
  const over = point.y - OVER_STREET;
  const site = over > 0 && velocity.y < 0 ? LOW.find(({ min, max }) => point.x > min.x && point.x < max.x && point.z > min.z && point.z < max.z) : undefined;
  /** Seconds until the drone is as low as a street's air, and until it is out of the site. */
  const [toLow, toBorder] = site ? [over / -velocity.y, Math.min(toSide(site, point, velocity, "x"), toSide(site, point, velocity, "z"))] : [0, 0];
  for (const axis of AXES) {
    const speed = Math.abs(velocity[axis]);
    if (speed < 1e-3) continue;
    let most = speedToEdge(runway(point, axis, velocity[axis])) + loose;
    if (site) {
      const [left, seconds] = axis === "y" ? [over, toBorder] : [toSide(site, point, velocity, axis) * speed, toLow];
      most = Math.min(most, speedToEdge(left) + AHEAD * seconds);
    }
    if (speed <= most) continue;
    velocity[axis] *= Math.max(most, speed - HARDEST * dt) / speed;
    if (axis !== "y") taken = Math.max(taken, speed - most);
  }
  return taken;
}

/** Whether a point is in the room, in the window or on the balcony behind its rail. */
export function indoors(point: Vector3): boolean {
  return !outdoors(point) || BALCONY.containsPoint(point);
}

/** Metres from the balcony to a point beyond its rail, 0 indoors, and the way out to it in `out`. */
export function pastRail(point: Vector3, out: Vector3): number {
  if (indoors(point)) return 0;
  const away = out.subVectors(point, BALCONY.clampPoint(point, inside)).length();
  out.divideScalar(Math.max(away, 1e-9));
  return away;
}

/** Metres that a point is behind the rail: 0 in the open air, Infinity in the room. */
export function behindRail(point: Vector3): number {
  if (!outdoors(point)) return Infinity;
  return indoors(point) ? Math.min(RAIL.z - point.z, point.x - RAIL.x0, RAIL.x1 - point.x) : 0;
}

/** Metres from a point along `way` to the next wall, or to the balcony, where the drone is slow again. */
function wayAhead(point: Vector3, solids: Pick<Solids, "cast">): number {
  const open = solids.cast(point, way, SIGHT);
  return ray.set(point, way).intersectBox(BALCONY, inside) ? Math.min(open, inside.distanceTo(point)) : open;
}

/**
 * How many times faster than in the room the drone may fly here: 1 in the room, on the balcony and close to any wall,
 * and up to MOST_STRETCH in the open.
 */
export function stretchAt({ position, velocity }: Pick<Drone, "position" | "velocity">, solids: Pick<Solids, "room" | "cast">): number {
  if (indoors(position)) return 1;
  const speed = velocity.length();
  let ahead = SIGHT;
  spot.copy(position);
  if (speed > 1e-3) {
    way.copy(velocity).divideScalar(speed);
    ahead = wayAhead(position, solids);
    spot.addScaledVector(way, Math.min(LOOK.most, speed * LOOK.seconds, ahead / 2));
  }
  const wide = MathUtils.lerp(1, MOST_STRETCH, MathUtils.smoothstep(solids.room(spot, FULL), STARTS, FULL));
  return Math.min(wide, 1 + STOPS * ahead);
}

/** The stretch after another `dt` seconds. It never jumps: the drone would stop as at a wall, and the camera with it. */
export function nextStretch(drone: Pick<Drone, "position" | "velocity" | "stretch" | "push">, solids: Pick<Solids, "room" | "cast">, dt: number): number {
  const { stretch, push } = drone;
  const here = stretchAt(drone, solids);
  return Math.abs(stretch - here) < 1e-3 ? here : MathUtils.damp(stretch, here, here > stretch ? GROW * (1 + push) : SHRINK, dt);
}
