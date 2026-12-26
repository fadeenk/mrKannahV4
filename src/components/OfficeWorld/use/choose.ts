import { MathUtils, Vector3, type Ray } from "three";
import { closestPoint, depthIn, distanceTo, passing, SKIN, type Cast, type Target } from "./boxes.ts";
import { companiesOf } from "./company.ts";

/**
 * Which object the visitor means. Where things stand together it is the one that the view or the pointer rests on.
 * Where they stand apart, the one in reach that the drone looks at.
 */

const REACH = 0.45;
/** Looking straight at an object reaches this much further; the cosines are where that starts and is complete. */
const GAZE = 1.8;
const GAZE_FROM = 0.75;
const GAZE_FULL = 0.96;
/** An object stays chosen a little past its reach. */
const LET_GO = 1.2;
/** How much better another object must be, and how long the choice stands at least, seconds. */
const HOLD = 0.16;
const HOLD_SECONDS = 0.35;
/** Something may pass in front for this long. */
const HIDDEN_SECONDS = 0.3;
/** A drone that moved less than this, metres, and turned less than this (cosine) still means what it just used. */
const STAYS = 0.12;
const STAYS_TURNED = 0.96;
/** What lies further behind the drone than this (cosine) is not meant. */
const BEHIND = -0.25;
const DISTANCE_WEIGHT = 0.6;
const LOOK_WEIGHT = 0.8;

/** Pointing at a thing in company reaches this far, metres: a whole shelf is in the picture from there. */
export const POINT_REACH = 1.45;
/** It may miss a thing in company by this angle, radians, and then means the nearest one. */
const NEAR_MISS = 0.087;
/** The view rests on a neighbour this long before the choice goes there, seconds, so that a sweep passes over it. */
const SETTLES = 0.06;
/** A thing in company keeps the choice this far past its edge, metres and radians. */
const EDGE = 0.003;
const EDGE_ANGLE = 0.01;
/** A drone that turned less than this, radians, and moved less than this, metres, was not moved by the visitor. */
const NUDGE = 0.005;
const CREEP = 0.05;
/** The view counts as pointing at a company within this angle of one of its things, radians. */
const POINTS_WITHIN = 0.2;

/** Farther than anything in the world that a drone can reach, metres. */
const FAR = 20;

const toward = new Vector3();
const touched = new Vector3();
const open: Cast = (_origin, _direction, far) => far;

export function inReach(target: Target, from: Vector3): boolean {
  return distanceTo(target, from) < (target.reach ?? REACH) * LET_GO;
}

/** How straight the drone looks at a box: 1 when its view passes through it, -1 when the box is behind it. */
function facing(target: Target, from: Vector3, view: Vector3): number {
  const [x, y, z] = target.at;
  toward.set(x, y, z);
  const away = toward.distanceTo(from);
  toward.copy(from).addScaledVector(view, away);
  closestPoint(target, toward, toward).sub(from);
  const far = toward.length();
  return far < 0.02 ? 1 : toward.dot(view) / far;
}

type Pointing<T> = {
  cast: Cast;
  /** Metres along the ray. */
  far: number;
  /** How far beside a target the ray may pass, radians. */
  slack: number | ((target: T) => number);
  /** Whether a target counts that the ray itself does not touch. Without it, one that something hides does not. */
  seen?: (target: T) => boolean;
  /** The one that is chosen now: it keeps the choice a little past its edge. */
  held?: T | null;
};

/** Whether a spot lies beside a box, just past its edge, for eyes that look along `direction`. */
function pastEdge(target: Target, spot: Vector3, direction: Vector3): boolean {
  const past = closestPoint(target, spot, toward).sub(spot).length();
  return past > 0 && past <= EDGE && Math.abs(toward.dot(direction)) < past * 0.7;
}

/** What a ray points at: the target that it touches, or else the one that it passes closest to. */
export function pointedAt<T extends Target>(targets: readonly T[], ray: Ray, how: Pointing<T>): T | null {
  const surface = how.cast(ray.origin, ray.direction, how.far + 1);
  ray.at(surface, touched);
  let best: T | null = null;
  let bestScore = Infinity;
  for (const target of targets) {
    const held = target === how.held;
    const off = distanceTo(target, touched);
    let score: number;
    if (surface <= how.far + SKIN && held && pastEdge(target, touched, ray.direction)) score = -1;
    // Boxes may share a corner: the one whose own face the ray touches comes first.
    else if (surface <= how.far + SKIN && off <= SKIN) score = off > 0 ? 0.1 + off : depthIn(target, touched) * 0.01;
    else {
      const { angle, along } = passing(target, ray);
      const miss = Math.max(0, angle - (held ? EDGE_ANGLE : 0));
      score = 1 + miss;
      if (score >= bestScore || along > how.far) continue;
      if (miss > (typeof how.slack === "number" ? how.slack : how.slack(target))) continue;
      if (!(how.seen ? how.seen(target) : along <= surface + SKIN)) continue;
    }
    if (score >= bestScore) continue;
    best = target;
    bestScore = score;
  }
  return best;
}

/** Keeps the object that the visitor means, without flicker between neighbours. */
export class Choice<T extends Target> {
  current: T | null = null;
  /** The view decides now, near things that stand together: a mark in its middle shows what it points at. */
  points = false;
  private since = 0;
  private hidden = 0;
  private pointed: T | null = null;
  private rests = 0;
  private pinned = false;
  private readonly pinnedAt = new Vector3();
  private readonly pinnedView = new Vector3();
  private readonly companies: ReadonlyMap<T, readonly T[]>;
  private readonly targets: readonly T[];
  private readonly visible: (target: T, from: Vector3) => boolean;
  private readonly cast: Cast;
  private readonly there: (target: T) => boolean;

  /** `there` is false for a thing that has not loaded: it may be solid before it shows. */
  constructor(
    targets: readonly T[],
    visible: (target: T, from: Vector3) => boolean,
    cast: Cast = open,
    there: (target: T) => boolean = () => true,
  ) {
    this.targets = targets;
    this.visible = visible;
    this.cast = cast;
    this.there = there;
    this.companies = companiesOf(targets);
  }

  /** What stands together with a target, itself included; nothing when it stands alone. */
  company(target: T): readonly T[] {
    return this.companies.get(target) ?? [];
  }

  /** What `aim` points at for a drone at `from`. */
  private under(from: Vector3, aim: Ray): T | null {
    const held = this.current;
    const near = this.targets.filter((target) => {
      const reach = (target.reach ?? REACH) * GAZE;
      const far = this.companies.has(target) ? Math.max(POINT_REACH, reach) : reach;
      return distanceTo(target, from) < far * (target === held ? LET_GO : 1) && this.there(target);
    });
    return pointedAt(near, aim, {
      cast: this.cast,
      far: FAR,
      slack: (target) => (this.companies.has(target) ? NEAR_MISS : 0),
      seen: (target) => this.visible(target, from),
      held,
    });
  }

  /** `view` is the unit direction the drone looks along, `aim` the line through what the visitor points with. */
  update(dt: number, from: Vector3, view: Vector3, aim?: Ray): T | null {
    this.since += dt;
    const { current } = this;
    const pointed = aim ? this.under(from, aim) : null;
    this.rests = pointed === this.pointed ? this.rests + dt : 0;
    this.pointed = pointed;
    const { pinnedAt, pinnedView } = this;
    const still = this.pinned && from.distanceTo(pinnedAt) < CREEP && view.angleTo(pinnedView) < NUDGE;
    this.points = aim !== undefined && !still && this.pointsAtCompany(from, aim);
    if (this.pinned) {
      const stays = from.distanceTo(pinnedAt) < STAYS && view.dot(pinnedView) > STAYS_TURNED;
      if (still || (stays && pointed === null)) return current;
      this.pinned = false;
    }
    if (pointed) return this.follow(pointed);
    return this.weigh(dt, from, view);
  }

  private pointsAtCompany(from: Vector3, aim: Ray): boolean {
    for (const target of this.companies.keys())
      if (distanceTo(target, from) < POINT_REACH && passing(target, aim).angle < POINTS_WITHIN && this.there(target)) return true;
    return false;
  }

  /** Goes to what the visitor points at: at once between neighbours, after a moment between things far apart. */
  private follow(pointed: T): T | null {
    const { current } = this;
    if (pointed === current) {
      this.hidden = 0;
      return current;
    }
    const near = current === null || this.company(current).includes(pointed);
    if (this.rests >= SETTLES && (near || this.since >= HOLD_SECONDS)) this.set(pointed);
    return this.current;
  }

  /** The object in reach that the drone looks at. */
  private weigh(dt: number, from: Vector3, view: Vector3): T | null {
    const { current } = this;
    let best: T | null = null;
    let bestScore = Infinity;
    let currentScore = Infinity;
    for (const target of this.targets) {
      const held = target === current;
      const reach = target.reach ?? REACH;
      const slack = held ? LET_GO : 1;
      const away = distanceTo(target, from);
      if (away >= reach * GAZE * slack) continue;
      const looked = facing(target, from, view);
      const gaze = MathUtils.lerp(1, GAZE, MathUtils.smoothstep(looked, GAZE_FROM, GAZE_FULL));
      if (looked < BEHIND || away >= reach * gaze * slack) continue;
      const score = (away / reach) * DISTANCE_WEIGHT + (1 - looked) * LOOK_WEIGHT;
      if (held) currentScore = score;
      else if (score < bestScore && this.visible(target, from)) {
        best = target;
        bestScore = score;
      }
    }
    this.hidden = currentScore < Infinity && !this.visible(current as T, from) ? this.hidden + dt : 0;
    const keeps = currentScore < Infinity && this.hidden < HIDDEN_SECONDS;
    if (keeps && (this.since < HOLD_SECONDS || bestScore > currentScore - HOLD)) return current;
    if (best !== current) this.set(best);
    return this.current;
  }

  /** Makes a choice for the visitor, or drops it. */
  set(target: T | null): void {
    this.current = target;
    this.since = this.hidden = 0;
    this.pinned = false;
  }

  /** The visitor points anew: what was chosen for them no longer stays by itself. */
  letGo(): void {
    this.pinned = false;
  }

  /** Something chose this one for the visitor: it stays until the drone moves or turns away, or points at another. */
  pin(target: T, from: Vector3, view: Vector3): void {
    this.set(target);
    this.pinned = true;
    this.pinnedAt.copy(from);
    this.pinnedView.copy(view);
  }
}
