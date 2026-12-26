import { MathUtils } from "three";
import { BOOST_SECONDS } from "./landing-plan.ts";

/** It comes on and dies away over these times, seconds. */
const COMES = 0.4;
const GOES = 1.6;

/** The charge that the drone takes from the pad. */
export class PadBoost {
  /** Seconds left at full strength. */
  left = 0;
  private ramp = 0;

  /** Strength now, 0 to 1. */
  get level(): number {
    return MathUtils.smoothstep(this.ramp, 0, 1);
  }

  /** `share` of a full ring. A short stop on the pad takes nothing away. */
  take(share: number): void {
    this.left = Math.max(this.left, BOOST_SECONDS * share);
  }

  /** The seconds count only while the visitor has the drone. */
  update(dt: number, counts: boolean): void {
    if (counts) this.left = Math.max(0, this.left - dt);
    this.ramp = MathUtils.clamp(this.ramp + (this.left > 0 ? dt / COMES : -dt / GOES), 0, 1);
  }
}
