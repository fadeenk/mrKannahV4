import { MathUtils, Vector3 } from "three";
import type { Drone } from "../../sim/drone.ts";
import { PLATE_AT } from "./landing-plan.ts";

/** Middle of the plate's top. */
export const PLATE = new Vector3(...PLATE_AT);
/** From the plate up to the middle of a drone that stands on its belly. */
const BELLY = 0.0126;
/** Heading with the nose to the room. */
export const NOSE_OUT = Math.PI;
/** Where the visitor gets the drone back. */
export const OUT = new Vector3(PLATE.x, 1.1, -2.02);
/** In front of this plane the drone is clear of the shelf. */
const FREE_Z = -2.52;
/** It lines up with the bay in front of this plane, wherever it comes from. */
const DOOR_Z = -2.38;

/** The way in, seconds from its start. The parts overlap, so that nothing stops and starts again. */
const IN = {
  /** In line with the bay, which is done before the drone reaches the shelf. */
  align: [0, 0.95],
  enter: [0.1, 1.5],
  turn: [0.75, 1.85],
  sink: [1.5, 2.5],
} as const;
/** Height over the plate at which it turns. */
const HOVER = 0.112;
/** A start this far away, metres, takes the plain time; a longer way takes longer. */
const NEAR = 0.7;
/** The rotors run down after the touch, seconds. */
const RUN_DOWN = 1.15;
/** The plate gives way under the drone, metres, and swings this fast, rad/s, for this long, 1/s. */
const GIVE = 0.0014;
const SWING = 24;
const STILL = 7;
/** The nose dips when the belly meets the plate, radians. */
const NOD = 0.045;

/** The way out: how long still rotors need, when it moves out after the lift, and for how long, seconds. */
const RUN_UP = 0.65;
const HURRIED_RUN_UP = 0.45;
const RISE = 0.7;
const OUT_AFTER = 0.3;
const OUT_SECONDS = 1.1;
/** The ball can push the drone this far aside, metres, and the drone keeps to its way. More is another place. */
const SHOVED = 0.12;
/** Height at which another pilot can take it out of the bay. */
const HANDOVER = 1.045;

export type PadPhase = "away" | "landing" | "standing" | "leaving";

const ease = (t: number, [from, to]: readonly [number, number]): number => MathUtils.smootherstep(t, from, to);

function turnBetween(from: number, to: number): number {
  return MathUtils.euclideanModulo(to - from + Math.PI, Math.PI * 2) - Math.PI;
}

/** Flies the drone onto the pad and off it again: fixed ways through the open bay that touch nothing. */
export class PadFlight {
  phase: PadPhase = "away";
  /** Another pilot waits for the drone: it gets it as soon as it hovers in the bay. */
  hurried = false;
  /** Hears when something else moved the drone, so that the pad has let go of it. */
  onTaken: () => void = () => undefined;
  private t = 0;
  private stretch = 1;
  private turn = 0;
  private touched = false;
  private runUp = 0;
  private readonly from = { at: new Vector3(), yaw: 0, pitch: 0, rotors: 1 };
  private readonly last = new Vector3();
  private readonly drone: Drone;

  constructor(drone: Drone) {
    this.drone = drone;
  }

  /** The belly is on the plate. */
  get down(): boolean {
    return this.phase === "standing" || (this.phase === "landing" && this.touched);
  }

  /** From wherever the drone is in front of the bay. */
  land(): void {
    this.begin("landing");
    const { at, yaw } = this.from;
    this.stretch = MathUtils.clamp(Math.hypot(at.x - PLATE.x, at.z - PLATE.z) / NEAR, 1, 2);
    // The nose goes round by the side away from the eye, so that the headlight does not sweep over the picture.
    const away = -MathUtils.euclideanModulo(yaw - NOSE_OUT, Math.PI * 2);
    this.turn = away < -Math.PI * 1.3 ? away + Math.PI * 2 : away;
  }

  /** On the pad at once, with still rotors. */
  stand(): void {
    const { drone } = this;
    drone.position.copy(PLATE).y += BELLY;
    drone.velocity.set(0, 0, 0);
    drone.yaw += turnBetween(drone.yaw, NOSE_OUT);
    drone.pitch = drone.leanForward = drone.leanRight = drone.rotors = 0;
    this.begin("standing");
    this.touched = true;
  }

  /** Off the pad and out of the bay. In free air already, it gives the drone back at once. */
  leave(): void {
    if (this.phase !== "landing" && this.phase !== "standing") return;
    if (this.lost()) return;
    if (!this.touched && this.drone.position.z > FREE_Z) {
      this.letGo();
      return;
    }
    this.begin("leaving");
    this.turn = turnBetween(this.from.yaw, NOSE_OUT);
  }

  /** Gives the drone back as it is, in the air. */
  letGo(): void {
    const { drone } = this;
    this.phase = "away";
    this.touched = this.hurried = false;
    drone.rotors = 1;
    if (drone.guide === this.guide) drone.guide = null;
  }

  private begin(phase: PadPhase): void {
    const { drone, from } = this;
    this.phase = phase;
    this.t = 0;
    this.touched = this.hurried = false;
    from.at.copy(drone.position);
    from.yaw = drone.yaw;
    from.pitch = drone.pitch;
    from.rotors = drone.rotors;
    this.last.copy(drone.position);
    drone.guide = this.guide;
  }

  /** Lets go of a drone that is not where it was left: the start again (R), or a cut to another place. */
  private lost(): boolean {
    if (this.drone.position.distanceTo(this.last) < SHOVED) return false;
    this.letGo();
    this.onTaken();
    return true;
  }

  private readonly guide = (dt: number): void => {
    const { drone, last } = this;
    if (this.lost()) return;
    this.t += dt;
    if (this.phase === "landing") this.come();
    else if (this.phase === "leaving") this.go();
    else drone.position.copy(PLATE).y += BELLY;
    last.copy(drone.position);
  };

  private come(): void {
    const { drone, from } = this;
    const t = this.t / this.stretch;
    const aligned = ease(t, IN.align);
    const [, touch] = IN.sink;
    const since = (t - touch) * this.stretch;
    const high = MathUtils.lerp(from.at.y, PLATE.y + HOVER, aligned);
    const door = MathUtils.lerp(from.at.z, Math.max(from.at.z, DOOR_Z), aligned);
    drone.position.set(
      MathUtils.lerp(from.at.x, PLATE.x, aligned),
      MathUtils.lerp(high, PLATE.y + BELLY, ease(t, IN.sink)),
      MathUtils.lerp(door, PLATE.z, ease(t, IN.enter)),
    );
    drone.yaw = from.yaw + this.turn * ease(t, IN.turn);
    drone.pitch = from.pitch * (1 - aligned);
    if (since < 0) return;
    if (!this.touched) drone.leanForward += NOD;
    this.touched = true;
    drone.position.y -= GIVE * Math.sin(since * SWING) * Math.exp(-since * STILL);
    drone.rotors = Math.max(0, 1 - since / RUN_DOWN) ** 1.5;
    if (drone.rotors === 0) this.phase = "standing";
  }

  private go(): void {
    const { drone, from, t } = this;
    if (t <= 0.05) this.runUp = (1 - from.rotors) * (this.hurried ? HURRIED_RUN_UP : RUN_UP);
    const lift = this.runUp * 0.75;
    drone.rotors = MathUtils.lerp(from.rotors, 1, this.runUp > 0 ? MathUtils.smoothstep(t, 0, this.runUp) : 1);
    const risen = ease(t, [lift, lift + RISE]);
    // Past 1 in the last step, which is then as long as the others.
    const out = Math.max(0, (t - lift - OUT_AFTER) / OUT_SECONDS);
    drone.position.set(
      MathUtils.lerp(from.at.x, PLATE.x, risen),
      MathUtils.lerp(from.at.y, OUT.y, risen),
      // It picks up speed all the way, so that the visitor gets a drone that flies.
      MathUtils.lerp(from.at.z, OUT.z, out * out),
    );
    drone.yaw = from.yaw + this.turn * risen;
    drone.pitch = from.pitch * (1 - risen);
    if (out >= 1 || (this.hurried && drone.rotors === 1 && drone.position.y > HANDOVER)) this.letGo();
  }
}
