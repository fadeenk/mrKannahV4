import { Vector3 } from "three";

const RESTS = 0.1;
const STARTS = 0.07;
const TAKES_AFTER = 0.5;
const ENDS_AFTER = 1.4;

export class LookAround<T> {
  on = false;
  other: T | null = null;
  private rested = 0;
  private readonly from = new Vector3();
  private readonly before = new Vector3();

  update(dt: number, direction: Vector3, free: boolean, find: () => T | null): T | null {
    const rests = direction.angleTo(this.before) < RESTS * dt;
    this.before.copy(direction);
    if (!free) {
      this.stop();
      this.from.copy(direction);
      return null;
    }
    if (!this.on) {
      if (direction.angleTo(this.from) < STARTS) return null;
      this.on = true;
    }
    const other = find();
    this.rested = rests && other === this.other ? this.rested + dt : 0;
    this.other = other;
    if (other && this.rested > TAKES_AFTER) return other;
    if (!other && this.rested > ENDS_AFTER) {
      this.stop();
      this.from.copy(direction);
    }
    return null;
  }

  stop(): void {
    this.on = false;
    this.other = null;
    this.rested = 0;
  }
}
