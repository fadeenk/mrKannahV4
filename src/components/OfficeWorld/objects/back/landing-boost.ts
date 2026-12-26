import { MathUtils } from "three";
import { BOOST_SECONDS } from "./landing-plan.ts";

const COMES = 0.4;
const GOES = 1.6;

export class PadBoost {
  left = 0;
  private ramp = 0;

  get level(): number {
    return MathUtils.smoothstep(this.ramp, 0, 1);
  }

  take(share: number): void {
    this.left = Math.max(this.left, BOOST_SECONDS * share);
  }

  update(dt: number, counts: boolean): void {
    if (counts) this.left = Math.max(0, this.left - dt);
    this.ramp = MathUtils.clamp(this.ramp + (this.left > 0 ? dt / COMES : -dt / GOES), 0, 1);
  }
}
