import { MathUtils, Vector3 } from "three";
import { behindRail, indoors, pastRail } from "./airspace.ts";
import { askedWay, BOOST, CRUISE, type Drone, type Pilot } from "./drone.ts";

/** The drone gets its push within this many metres past the rail, when it flies out at least this fast, m/s. */
const REACH = 0.6;
const BRISK = 0.6;
/** Share of a full push without boost. */
const SOFT = 0.7;
/** Whoever was this far behind the rail again, metres, gets a push the next time, but not within these seconds. */
const BACK_IN = 0.35;
const APART = 1.5;
/** The push stays full for some seconds, then fades, 1/s, until it is too weak to feel. */
const HOLD = 0.35;
const FADE = 2.5;
const WEAK = 0.02;

const out = new Vector3();
const asked = new Vector3();

/**
 * The push that the drone gets as it crosses the balcony's rail outward. It only makes the drone faster on the way
 * that the pilot asks for: `drone.push` works through `powerOf`.
 */
export class RailPush {
  private ready = false;
  private since = Infinity;

  /** Once per step, after the drone moved. `led`: something else than the visitor flies it. Returns the strength of a push that starts now, else 0. */
  update(drone: Drone, pilot: Pilot, led: boolean, dt: number): number {
    const { position, velocity } = drone;
    this.since += dt;
    if (indoors(position)) {
      drone.push = 0;
      if (behindRail(position) > BACK_IN && this.since > APART) this.ready = true;
      return 0;
    }
    if (this.since > HOLD && drone.push > 0) {
      drone.push = MathUtils.damp(drone.push, 0, FADE, dt);
      if (drone.push < WEAK) drone.push = 0;
    }
    if (!this.ready) return 0;
    if (pastRail(position, out) > REACH) this.ready = false;
    else if (!led && velocity.dot(out) > BRISK && askedWay(drone, pilot, asked).dot(out) > 0.3) {
      this.ready = false;
      this.since = 0;
      drone.push = MathUtils.lerp(SOFT, 1, MathUtils.smoothstep(velocity.dot(out), CRUISE, BOOST));
      return drone.push;
    }
    return 0;
  }
}
