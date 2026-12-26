import { Box3, MathUtils, Ray, Vector3 } from "three";
import { AIRSPACE } from "../../../data/office-world.ts";
import { FLOOR_Y, RAIL, SLAB } from "../outside/balcony-layout.ts";
import { OPEN_AIR } from "../outside/sites.ts";
import type { Drone } from "./drone.ts";
import type { Solids } from "./solids.ts";

const boxes = [...AIRSPACE, ...OPEN_AIR].map(({ min, max }) => new Box3(new Vector3(...min), new Vector3(...max)));
const HOME = boxes[2];
const BALCONY = new Box3(new Vector3(RAIL.x0, FLOOR_Y, 0), new Vector3(RAIL.x1, SLAB.y0, RAIL.z));
const OVER_STREET = OPEN_AIR[0].min[1];
const LOW = boxes.slice(AIRSPACE.length).filter(({ min }) => min.y < OVER_STREET);

const STARTS = 1;
const FULL = 8;
export const MOST_STRETCH = 4.5;
const LOOK = { seconds: 3, most: 4 } as const;
const SIGHT = 10;
const STOPS = 0.35;

const GROW = 5;
const SHRINK = 6;

const BRAKE = 5;
const CLOSE = 2.5;
const AHEAD = 9;
const HARDEST = 12;
const SLACK = 0.03;
const RISE = 0.8;
const CLEAR = 0.3;
const FADE = 1.5;

const AXES = ["x", "y", "z"] as const;
type Axis = (typeof AXES)[number];

const inside = new Vector3();
const best = new Vector3();
const way = new Vector3();
const spot = new Vector3();
const ray = new Ray();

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

export function outdoors(point: Vector3): boolean {
  return point.z > 0.1;
}

export function fromHome(point: Vector3): number {
  return outdoors(point) ? HOME.distanceToPoint(point) : 0;
}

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

function toSide({ min, max }: Box3, point: Vector3, velocity: Vector3, axis: Axis): number {
  const speed = velocity[axis];
  return speed === 0 ? Infinity : ((speed > 0 ? max[axis] : min[axis]) - point[axis]) / speed;
}

function speedToEdge(left: number): number {
  const last = BRAKE / CLOSE ** 2;
  return left < last ? left * CLOSE : Math.sqrt(2 * BRAKE * (left - last / 2));
}

export function askAtEdge(point: Vector3, wanted: Vector3): void {
  const lift = Math.min(slowAtEdge(point, wanted) * RISE, speedToEdge(Math.max(0, OVER_STREET + CLEAR - point.y)));
  if (lift > wanted.y) wanted.y = Math.min(lift, wanted.y + 2 * lift);
}

export function slowAtEdge(point: Vector3, velocity: Vector3, dt = Infinity): number {
  const away = fromHome(point);
  if (away === 0) return 0;
  const loose = 1 / Math.max(1e-3, Math.min(1, away / FADE)) - 1;
  let taken = 0;
  const over = point.y - OVER_STREET;
  const site = over > 0 && velocity.y < 0 ? LOW.find(({ min, max }) => point.x > min.x && point.x < max.x && point.z > min.z && point.z < max.z) : undefined;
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

export function indoors(point: Vector3): boolean {
  return !outdoors(point) || BALCONY.containsPoint(point);
}

export function pastRail(point: Vector3, out: Vector3): number {
  if (indoors(point)) return 0;
  const away = out.subVectors(point, BALCONY.clampPoint(point, inside)).length();
  out.divideScalar(Math.max(away, 1e-9));
  return away;
}

export function behindRail(point: Vector3): number {
  if (!outdoors(point)) return Infinity;
  return indoors(point) ? Math.min(RAIL.z - point.z, point.x - RAIL.x0, RAIL.x1 - point.x) : 0;
}

function wayAhead(point: Vector3, solids: Pick<Solids, "cast">): number {
  const open = solids.cast(point, way, SIGHT);
  return ray.set(point, way).intersectBox(BALCONY, inside) ? Math.min(open, inside.distanceTo(point)) : open;
}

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

export function nextStretch(drone: Pick<Drone, "position" | "velocity" | "stretch" | "push">, solids: Pick<Solids, "room" | "cast">, dt: number): number {
  const { stretch, push } = drone;
  const here = stretchAt(drone, solids);
  return Math.abs(stretch - here) < 1e-3 ? here : MathUtils.damp(stretch, here, here > stretch ? GROW * (1 + push) : SHRINK, dt);
}
