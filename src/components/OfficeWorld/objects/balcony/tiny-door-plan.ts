import { MathUtils } from "three";

/**
 * Sizes and times of the tiny door. Metres and three.js axes; seconds from the knock. The door itself comes from
 * DOOR in design/office/next/parts/balcony_props.py: change both together.
 */

export const DOOR = {
  x: 2.664,
  /** Top of the step, of the threshold and of the floor behind it. */
  sill: -0.012,
  /** Half the clear width, and the clear height up to the top of the arch. */
  half: 0.039,
  high: 0.124,
  /** The lip that the leaf shuts against, and the front of the step. */
  lip: 0.2095,
  edge: 0.246,
  /** The leaf turns about its inner left edge, and is this wide. */
  hingeX: 2.664 - 0.0425,
  hingeZ: 0.1955,
  leaf: 0.085,
} as const;
/** Where the arch begins, over the sill. */
export const SPRING = DOOR.high - DOOR.half;

/** The little room in the thickness of the wall. */
export const ROOM = { x0: 2.592, x1: 2.732, z0: 0.02, z1: 0.187, y0: DOOR.sill, y1: 0.135 } as const;
/** The globe of the lamp over the workbench: high enough that the robot's shadow ends on the deck. */
export const LAMP = [2.713, 0.099, 0.148] as const;
/** Top of the workbench over the sill, and where it stands along the right wall. */
export const BENCH = { high: 0.03, x0: 2.709, z0: 0.092, z1: 0.178 } as const;

/** How far the leaf opens, radians. */
export const WIDE = 1.72;

/** Two knocks move the leaf, and the lamp outside blinks. */
const KNOCKS = [0.04, 0.27] as const;
const BLINK = 0.46;
const OPENS = [0.95, 1.65] as const;
/** The robot comes to the sill; the first time it pushes the ball before it, lets it go and follows. */
const COMES = [1.3, 2.05] as const;
const PUSHES = [1.48, 2.15] as const;
const FOLLOWS = [2.22, 2.85] as const;
/** It stays at the sill this long, and a knock meanwhile gives this much more. */
const STAYS = 2.35;
const MORE = 1.7;
const MOST_MORE = 2;
/** It rolls back in, and the leaf shuts behind it. */
const LEAVES = 0.8;
const SHUTS = [0.55, 1.3] as const;
/** With less motion the open door is a still picture for this long. */
const STILL = 6;

/** Where the robot waits, where it stands on the sill, and where it lets go of the ball. */
const BACK = { x: 2.676, z: 0.062 } as const;
export const FRONT = { x: 2.661, z: 0.2235 } as const;
const RELEASE = 0.109;
/** Room between the middle of the robot and the middle of the ball that it pushes. */
const BEFORE = 0.051;
/** The ball leaves the straight line this far to the side for each metre (hunt/door.ts). */
const SLANT = -0.15;
/** How far it comes with the ball before it lets go. */
const PUSH_WAY = 0.06;

/** The robot keeps this far from a drone that hovers right before the door. */
const DRONE_ROOM = 0.105;
const DRONE_LOW = 0.12;

const during = (t: number, [from, to]: readonly [number, number]): number =>
  MathUtils.smootherstep(t, from, to);

/** One small knock: the leaf gives way and falls back against the frame. */
function rattle(t: number): number {
  let angle = 0;
  for (const at of KNOCKS) {
    const s = t - at;
    if (s > 0 && s < 0.22) angle += 0.05 * Math.abs(Math.sin(s * 34)) * Math.exp(-s * 15);
  }
  return angle;
}

export type Moment = "shut" | "opens" | "pushes" | "comes" | "stays" | "leaves";

/** What the scene shows at one moment. */
export type Scene = {
  moment: Moment;
  /** Angle of the leaf, radians: 0 shut. */
  leaf: number;
  /** Strength of the lamp outside: 1 is its usual light. */
  lamp: number;
  robot: { x: number; z: number };
  /** Middle of the ball while the robot has it; null without one. */
  ball: { x: number; z: number } | null;
  /** The robot waves. */
  waves: boolean;
};

/** One visit: from the knock until the door is shut again. */
export class Visit {
  /** Seconds since the knock; Infinity when nobody is there. */
  private t = Infinity;
  private first = false;
  private more = 0;
  private wavesFrom = 0;
  private said = false;
  private still = 0;
  private readonly robot: { x: number; z: number } = { x: BACK.x, z: BACK.z };
  private readonly held = { x: 0, z: 0 };

  /** Whether somebody is out, or on the way. */
  get runs(): boolean {
    return this.t < Infinity || this.still > 0;
  }

  /** The robot is at the sill. */
  private get arrives(): number {
    return (this.first ? FOLLOWS : COMES)[1];
  }

  private get leaves(): number {
    return this.arrives + STAYS + this.more * MORE;
  }

  /**
   * Somebody knocks. `ball` says whether the robot has one to give away. Returns "again" for a knock that the
   * robot answers from the sill, and null for one that changes nothing.
   */
  knock(ball: boolean, calm: boolean): "opens" | "again" | null {
    if (calm) {
      const before = this.still > 0;
      this.still = STILL;
      this.t = Infinity;
      if (before) return null;
      this.said = false;
      return "opens";
    }
    if (!this.runs) {
      this.t = this.more = 0;
      this.first = ball;
      this.said = false;
      this.wavesFrom = this.arrives + 0.45;
      return "opens";
    }
    if (this.t > this.arrives && this.t < this.leaves - 0.25 && this.more < MOST_MORE) {
      this.more += 1;
      this.wavesFrom = this.t + 0.12;
      return "again";
    }
    return null;
  }

  /** Moves on. Returns true once in each visit: when the door stands open and the ball may go. */
  step(dt: number, calm: boolean): boolean {
    if (calm && this.t < Infinity) {
      this.t = Infinity;
      this.still = STILL;
    }
    if (this.still > 0) {
      this.still = Math.max(0, this.still - dt);
      return this.say(true);
    }
    if (this.t === Infinity) return false;
    this.t += dt;
    if (this.t > this.leaves + SHUTS[1]) this.t = Infinity;
    return this.say(this.t >= (this.first ? PUSHES : COMES)[1]);
  }

  private say(now: boolean): boolean {
    if (!now || this.said) return false;
    this.said = true;
    return true;
  }

  /** Writes the moment into `out`. `drone` is where the drone is: the robot does not roll into it. */
  show(out: Scene, drone: { x: number; y: number; z: number }): Scene {
    const { t, robot, held, leaves } = this;
    out.ball = null;
    out.robot = robot;
    out.waves = false;
    const front = this.frontFor(drone);
    if (this.still > 0) {
      out.moment = "stays";
      out.leaf = WIDE;
      out.lamp = 3;
      out.waves = true;
      robot.x = FRONT.x;
      robot.z = front;
      return out;
    }
    if (t === Infinity) {
      out.moment = "shut";
      out.leaf = 0;
      out.lamp = 1;
      robot.x = BACK.x;
      robot.z = BACK.z;
      return out;
    }
    const gone = during(t - leaves, [0, LEAVES]);
    const shut = during(t - leaves, SHUTS);
    out.leaf = t < OPENS[0] ? rattle(t) : WIDE * during(t, OPENS) * (1 - shut);
    out.lamp = this.lampAt(t) * (1 - shut) + shut;
    out.waves = t > this.wavesFrom && t < leaves + 0.35;
    out.moment = t < OPENS[0] ? "opens" : t < this.arrives ? "comes" : t < leaves ? "stays" : "leaves";

    if (this.first && t < FOLLOWS[1]) {
      // It gets faster toward the sill, and holds still for a moment after the push.
      const way = MathUtils.clamp((t - PUSHES[0]) / (PUSHES[1] - PUSHES[0]), 0, 1);
      robot.z = RELEASE - PUSH_WAY * (1 - way ** 3.1);
      robot.x = DOOR.x + SLANT * (robot.z - DOOR.edge);
      if (t < PUSHES[1]) {
        out.moment = "pushes";
        held.x = robot.x + SLANT * BEFORE;
        held.z = robot.z + BEFORE;
        out.ball = held;
      }
      const on = during(t, FOLLOWS);
      robot.x = MathUtils.lerp(robot.x, FRONT.x, on);
      robot.z = MathUtils.lerp(robot.z, front, on);
    } else {
      const on = during(t, COMES) * (1 - gone);
      robot.x = MathUtils.lerp(BACK.x, FRONT.x, on);
      robot.z = MathUtils.lerp(BACK.z, front, on);
    }
    return out;
  }

  private lampAt(t: number): number {
    const s = t - BLINK;
    if (s < 0) return 1;
    // Two blinks, then it burns brighter for the guest.
    if (s < 0.44) return 1 - 0.92 * Math.sin((s / 0.44) * Math.PI * 2) ** 2;
    return MathUtils.lerp(1, 3, MathUtils.smoothstep(s, 0.44, 0.8));
  }

  private frontFor({ x, y, z }: { x: number; y: number; z: number }): number {
    if (y > DRONE_LOW) return FRONT.z;
    const aside = Math.min(DRONE_ROOM, Math.abs(x - FRONT.x));
    const reach = Math.sqrt(DRONE_ROOM ** 2 - aside ** 2);
    return MathUtils.clamp(z - reach, 0.16, FRONT.z);
  }
}
