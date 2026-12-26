import { MathUtils, Vector3 } from "three";
import { BOOST_CLIMB, CLIMB, powerOf, type Drone, type Pilot } from "../sim/drone.ts";
import type { AirRoutes, Route } from "./air-route.ts";

/**
 * Flies the drone along a route by asking the flight model for speeds, like a skilled pilot. The visitor takes
 * over with any flight key or turn.
 */

/** Where to hover, which way to look, radians. */
export type Spot = { at: Vector3; yaw: number; pitch: number };
type Turn = { yaw: number; pitch: number };

/** Boost comes on over the first speed and goes off under the second, m/s. */
const BOOST_ON = 1;
const BOOST_OFF = 0.75;

/** Speed, m/s, and how fast it is picked up, m/s². */
const TOP_SPEED = 1.95;
const PICK_UP = 2.5;
/** A way longer than this, from far outside, is flown faster still. */
const LONG_WAY = 4.5;
const LONG_SPEED = 2.6;
const LONG_PICK_UP = 4;
/** The drone climbs slower than it flies ahead. */
const TOP_CLIMB = CLIMB * BOOST_CLIMB * 0.95;
/** Sideways pull in a curve, m/s². */
const CURVE_PULL = 3.2;
/** The same out in the open air over the quarter: the way home may be a hundred metres long. */
const OPEN = { speed: 21, pickUp: 9.5, climb: 10, curve: 13 } as const;
/** How far a pace, m/s, stretches what the drone can do. The room's own flights are slower than where it starts. */
const stretchFor = (pace: number): number => 1 + Math.max(0, pace - LONG_SPEED) / 2.4;
const SLOWEST = 0.22;
/** Pull back to the route, 1/s. */
const CORRECT = 5;
/** It asks for more than it wants, so the drone answers this many times faster than it would for a visitor. */
const SKILL = 2.2;
/** The route waits for a drone that is this far off it. */
const PATIENCE = 0.16;
const LOST = 0.2;
const LOST_SECONDS = 0.45;
const MAX_ROUTES = 4;
/** A flight that takes longer than this, or longer than it planned by half, ends with a cut. */
const MAX_SECONDS = 9;
const LATE = 1.5;
/** A flight this long looks where it goes. A shorter one does so only when that costs little extra turning. */
const LOOK_FROM = 2;
const SHORT_LOOK_FROM = 1.1;
const EXTRA_TURN = 1;
const LOOK_AHEAD = 0.5;
const TURN_SPEED = 2.9;
const TURN_TIME = 0.27;
const MAX_FLIGHT_PITCH = 0.34;
/** What still counts as there, and as standing still, m/s. */
const NEAR = 0.05;
const STILL = 0.12;
const NEAR_TURN = 0.05;
/** With less motion the page goes dark, the drone changes place, and the page comes back. */
const DARK_BEFORE = 0.16;
const DARK_AFTER = 0.14;
/** A nudge of the mouse with a click is not a wish to turn, radians. */
const NUDGE = 0.03;

const reference = new Vector3();
const asked = new Vector3();
const tangent = new Vector3();
const behind = new Vector3();

function turnBetween(from: number, to: number): number {
  return MathUtils.euclideanModulo(to - from + Math.PI, Math.PI * 2) - Math.PI;
}

/** A line of points with a speed at each. */
class Track {
  readonly length: number;
  readonly seconds: number;
  private readonly points: readonly Vector3[];
  private readonly along: number[] = [0];
  private readonly speed: number[];
  /** Seconds from each point to the end. */
  private readonly left: number[];

  private readonly limit: readonly number[];
  private readonly open: readonly number[];

  constructor({ points, limit, open }: Route, turn: number) {
    const { along } = this;
    this.points = points;
    this.limit = limit;
    this.open = open;
    for (let i = 1; i < points.length; i++) along.push(along[i - 1] + points[i].distanceTo(points[i - 1]));
    this.length = along[along.length - 1];
    const far = MathUtils.clamp((this.length - LONG_WAY) / 1.5, 0, 1);
    const top = MathUtils.clamp(0.45 + 0.65 * this.length, 0.5, MathUtils.lerp(TOP_SPEED, LONG_SPEED, far));
    const pickUp = MathUtils.lerp(PICK_UP, LONG_PICK_UP, far);
    this.speed = this.pace(top, pickUp);
    // A big turn needs time too: a slower flight looks calmer than a whirl on arrival.
    const least = 0.45 + Math.abs(turn) / 2;
    const slower = Math.min(1, this.times()[0] / least);
    if (slower < 1) this.speed = this.pace(top * slower, pickUp * slower * slower);
    this.left = this.times();
    this.seconds = this.left[0];
  }

  private pace(top: number, pickUp: number): number[] {
    const { points, along, limit, open } = this;
    const { lerp } = MathUtils;
    const speed = points.map((point, i) => {
      if (i === 0 || i === points.length - 1) return SLOWEST;
      const back = Math.max(0, i - 3);
      const on = Math.min(points.length - 1, i + 3);
      asked.subVectors(point, points[back]);
      tangent.subVectors(points[on], point);
      const bend = asked.lengthSq() && tangent.lengthSq() ? asked.angleTo(tangent) : 0;
      const curve = bend / Math.max(0.03, (along[on] - along[back]) / 2);
      const steep = Math.abs(points[on].y - points[back].y) / Math.max(1e-3, along[on] - along[back]);
      const climb = lerp(TOP_CLIMB, OPEN.climb, open[i]) / Math.max(steep, 1e-3);
      const pull = lerp(CURVE_PULL, OPEN.curve, open[i]);
      return Math.min(lerp(top, OPEN.speed, open[i]), limit[i], climb, Math.max(SLOWEST, Math.sqrt(pull / Math.max(curve, 1e-3))));
    });
    const reach = (from: number, i: number, gap: number): number => Math.sqrt(from * from + 2 * lerp(pickUp, OPEN.pickUp, open[i]) * gap);
    for (let i = 1; i < speed.length; i++) speed[i] = Math.min(speed[i], reach(speed[i - 1], i, along[i] - along[i - 1]));
    for (let i = speed.length - 2; i >= 0; i--)
      speed[i] = Math.min(speed[i], reach(speed[i + 1], i, along[i + 1] - along[i]));
    return speed;
  }

  private times(): number[] {
    const { along, speed } = this;
    const left = [...speed].fill(0);
    for (let i = speed.length - 2; i >= 0; i--) left[i] = left[i + 1] + (along[i + 1] - along[i]) / ((speed[i + 1] + speed[i]) / 2);
    return left;
  }

  /** Seconds from a place on the line to its end. */
  secondsAfter(distance: number): number {
    const next = this.along.findIndex((far) => far > distance);
    return next < 0 ? 0 : this.left[next];
  }

  /** The place on the line, and optionally its direction. Returns the speed there. */
  at(distance: number, place: Vector3, direction?: Vector3): number {
    const { points, along, speed } = this;
    if (points.length < 2) {
      place.copy(points[0]);
      direction?.set(0, 0, 0);
      return 0;
    }
    let low = 0;
    let high = points.length - 1;
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      if (along[mid] <= distance) low = mid;
      else high = mid;
    }
    const share = MathUtils.clamp((distance - along[low]) / Math.max(1e-6, along[high] - along[low]), 0, 1);
    place.lerpVectors(points[low], points[high], share);
    direction?.subVectors(points[high], points[low]).normalize();
    return MathUtils.lerp(speed[low], speed[high], share);
  }
}

type Landing = {
  /** The drone is there. */
  arrived: () => void;
  /** The visitor took over, with a flight key or with a look around. */
  taken: (by: "keys" | "look") => void;
};

export class Autopilot {
  private spot: Spot | null = null;
  private track: Track | null = null;
  private landing: Landing | null = null;
  private done = 0;
  private lostFor = 0;
  private seconds = 0;
  /** Seconds that the whole flight was to take when it began. */
  private planned = 0;
  private routes = 0;
  private boosting = false;
  private looksAhead = false;
  /** Seconds left of a cut to the spot; 0 when it flies. */
  private cutting = 0;
  private readonly turning = { yaw: 0, pitch: 0 };
  /** Keys that were already down at the start: they count again once the visitor lets go of them. */
  private readonly held = { forward: 0, right: 0, up: 0 };
  private fresh = false;
  private nudged = 0;
  private readonly drone: Drone;
  private readonly air: AirRoutes;
  private readonly ball: Vector3;
  private readonly jumped: () => void;

  /** `jumped` hears when a cut has put the drone somewhere else at once. */
  constructor(drone: Drone, air: AirRoutes, ball: Vector3, jumped: () => void = () => undefined) {
    this.drone = drone;
    this.air = air;
    this.ball = ball;
    this.jumped = jumped;
  }

  /** Has the drone, on the way or hovering. */
  get flying(): boolean {
    return this.spot !== null;
  }

  /** Share of the way that is behind the drone, 0 to 1. */
  get progress(): number {
    if (this.cutting > 0) return 0;
    return this.track ? this.done / Math.max(1e-6, this.track.length) : 1;
  }

  /**
   * Flies to a spot, or cuts to it when the visitor wants less motion, and hovers there until `release`.
   * Returns how many seconds it plans to take.
   */
  go(spot: Spot, landing: Landing, calm = false): number {
    this.spot = { at: spot.at.clone(), yaw: spot.yaw, pitch: spot.pitch };
    this.landing = landing;
    this.seconds = 0;
    this.routes = 0;
    this.fresh = true;
    this.nudged = 0;
    this.track = null;
    this.cutting = calm ? DARK_BEFORE + DARK_AFTER : 0;
    if (calm) return this.cutting;
    this.plan();
    return (this.planned = (this.track as Track | null)?.seconds ?? 0);
  }

  /** Stops and gives the drone back. */
  release(): void {
    this.spot = this.track = this.landing = null;
    this.boosting = false;
    this.cutting = 0;
    this.turning.yaw = this.turning.pitch = 0;
  }

  /** Puts the drone at the spot at once. */
  private cut(): void {
    const { drone, spot } = this;
    if (!spot) return;
    drone.position.copy(spot.at);
    drone.velocity.set(0, 0, 0);
    drone.yaw += turnBetween(drone.yaw, spot.yaw);
    drone.pitch = spot.pitch;
    this.turning.yaw = this.turning.pitch = 0;
    this.track = null;
    this.jumped();
  }

  /** Writes what the pilot asks this frame. Returns whether it has the drone. */
  steer(dt: number, pilot: Pilot, look: Turn): boolean {
    if (!this.spot) return false;
    const by = this.visitorTakes(dt, pilot, look);
    if (by) {
      const { landing } = this;
      this.release();
      landing?.taken(by);
      return false;
    }
    if (dt <= 0) return true;
    look.yaw = look.pitch = 0;
    if (this.cutting > 0) this.fade(dt, pilot);
    else if (this.track) this.follow(this.track, dt, pilot, look);
    else this.hover(dt, pilot, look);
    return true;
  }

  private visitorTakes(dt: number, pilot: Pilot, look: Turn): "keys" | "look" | null {
    const { held } = this;
    let pressed = false;
    for (const axis of ["forward", "right", "up"] as const) {
      const now = pilot[axis];
      if (this.fresh) held[axis] = now;
      else if (Math.abs(now) < 0.05) held[axis] = 0;
      else if (Math.abs(now - held[axis]) > 0.3) pressed = true;
    }
    this.fresh = false;
    this.nudged = Math.max(0, this.nudged - dt * 0.1) + Math.abs(look.yaw) + Math.abs(look.pitch);
    return pressed ? "keys" : this.nudged > NUDGE ? "look" : null;
  }

  private fade(dt: number, pilot: Pilot): void {
    pilot.forward = pilot.right = pilot.up = 0;
    const before = this.cutting;
    this.cutting -= dt;
    if (before > DARK_AFTER && this.cutting <= DARK_AFTER) this.cut();
    if (this.cutting <= 0) this.land();
  }

  private plan(): void {
    const { spot, drone } = this;
    if (!spot) return;
    const route = this.air.find(drone.position, spot.at, this.ball);
    this.track = new Track(route, turnBetween(drone.yaw, spot.yaw));
    this.looksAhead = this.worthLooking(this.track, spot);
    this.done = 0;
    this.lostFor = 0;
    this.routes += 1;
  }

  /** Whether the drone turns to where it goes first, or already looks at what it flies to. */
  private worthLooking(track: Track, spot: Spot): boolean {
    if (track.length > LOOK_FROM) return true;
    if (track.length < SHORT_LOOK_FROM) return false;
    const { drone } = this;
    tangent.subVectors(spot.at, drone.position);
    const way = Math.atan2(-tangent.x, -tangent.z);
    const detour = Math.abs(turnBetween(drone.yaw, way)) + Math.abs(turnBetween(way, spot.yaw));
    return detour - Math.abs(turnBetween(drone.yaw, spot.yaw)) < EXTRA_TURN;
  }

  private follow(track: Track, dt: number, pilot: Pilot, look: Turn): void {
    const { drone } = this;
    const spot = this.spot as Spot;
    this.seconds += dt;
    const pace = track.at(this.done, reference);
    // Out in the open the pilot flies faster than a visitor can.
    const stretch = stretchFor(Math.max(pace, drone.velocity.length()));
    drone.stretch = stretch;
    const off = behind.subVectors(reference, drone.position).length();
    this.done = Math.min(track.length, this.done + pace * dt * MathUtils.clamp(1.6 - off / PATIENCE / stretch, 0, 1));
    track.at(this.done, reference);

    // The drone answers late, so it is asked now for the speed of a moment ahead.
    const lead = 1 / SKILL / powerOf(drone, this.boosting).response;
    const next = track.at(Math.min(track.length, this.done + pace * lead), asked, tangent);
    const ending = this.done + pace * lead >= track.length;
    asked.copy(tangent).multiplyScalar(ending ? 0 : next);
    behind.subVectors(reference, drone.position);
    asked.addScaledVector(behind, CORRECT);
    asked.sub(drone.velocity).multiplyScalar(SKILL).add(drone.velocity);
    this.boosting = pace > (this.boosting ? BOOST_OFF : BOOST_ON);
    this.ask(asked, pilot);

    this.lostFor = off > LOST * stretch ? this.lostFor + dt : 0;
    const left = track.length - this.done;
    if (this.looksAhead && track.secondsAfter(this.done) > this.turnSeconds(spot)) {
      track.at(Math.min(track.length, this.done + LOOK_AHEAD * stretch), tangent);
      tangent.sub(drone.position);
      const flat = Math.hypot(tangent.x, tangent.z);
      const climb = MathUtils.clamp(Math.atan2(tangent.y, flat) * 0.6, -MAX_FLIGHT_PITCH, MAX_FLIGHT_PITCH);
      // Straight up or down has no heading.
      this.turnTo(flat > 0.12 ? Math.atan2(-tangent.x, -tangent.z) : drone.yaw, climb, dt, look);
    } else this.turnTo(spot.yaw, spot.pitch, dt, look);

    const there =
      left < 0.002 &&
      drone.position.distanceTo(spot.at) < NEAR &&
      drone.velocity.length() < STILL &&
      Math.abs(turnBetween(drone.yaw, spot.yaw)) < NEAR_TURN &&
      Math.abs(drone.pitch - spot.pitch) < NEAR_TURN;
    if (there) this.land();
    else if (this.seconds > Math.max(MAX_SECONDS, this.planned * LATE) || this.routes > MAX_ROUTES) {
      this.cut();
      this.land();
    } else if (this.lostFor > LOST_SECONDS || (left < 0.002 && this.settled())) this.plan();
  }

  /** At the end of a route that stops short of the spot, and standing still. */
  private settled(): boolean {
    const { drone } = this;
    const spot = this.spot as Spot;
    return drone.velocity.length() < 0.03 && drone.position.distanceTo(spot.at) > NEAR;
  }

  private land(): void {
    this.track = null;
    this.landing?.arrived();
  }

  private turnSeconds(spot: Spot): number {
    return 0.5 + Math.abs(turnBetween(this.drone.yaw, spot.yaw)) / (TURN_SPEED * 0.8);
  }

  private hover(dt: number, pilot: Pilot, look: Turn): void {
    const spot = this.spot as Spot;
    asked.subVectors(spot.at, this.drone.position).multiplyScalar(2.6).clampLength(0, 0.7);
    this.boosting = false;
    this.ask(asked, pilot);
    this.turnTo(spot.yaw, spot.pitch, dt, look);
  }

  /** Turns a wanted speed, m/s in the room, into sticks. */
  private ask(speed: Vector3, pilot: Pilot): void {
    const { yaw, pitch } = this.drone;
    const fast = speed.length();
    const { top, climb } = powerOf(this.drone, this.boosting);
    if (fast > top * 0.97) speed.multiplyScalar((top * 0.97) / fast);
    const ahead = -Math.sin(yaw) * speed.x - Math.cos(yaw) * speed.z;
    pilot.forward = ahead / (top * Math.cos(pitch));
    pilot.right = (Math.cos(yaw) * speed.x - Math.sin(yaw) * speed.z) / top;
    pilot.up = (speed.y - pilot.forward * Math.sin(pitch) * top) / climb;
    pilot.boost = this.boosting;
  }

  private turnTo(yaw: number, pitch: number, dt: number, look: Turn): void {
    const { drone, turning } = this;
    look.yaw = spring(turnBetween(drone.yaw, yaw), turning, "yaw", dt);
    look.pitch = spring(pitch - drone.pitch, turning, "pitch", dt);
  }
}

/** One step of a critically damped spring over `away`, with a top speed. Returns the step. */
function spring(away: number, turning: Turn, axis: "yaw" | "pitch", dt: number): number {
  const stiff = 2 / TURN_TIME;
  const x = stiff * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const reach = TURN_SPEED * TURN_TIME;
  const change = -MathUtils.clamp(away, -reach, reach);
  const push = (turning[axis] + stiff * change) * dt;
  turning[axis] = (turning[axis] - stiff * push) * decay;
  const step = -change + (change + push) * decay;
  return step;
}
