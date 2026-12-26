import { Vector3 } from "three";

/** The view rests when it turns slower than this, radians a second. */
const RESTS = 0.1;
/** A turn smaller than this, radians, is not a look around: a finger that taps may roll the view by as much. */
const STARTS = 0.07;
/** A look that rests on another thing this long takes it, and one that rests on nothing this long ends, seconds. */
const TAKES_AFTER = 0.5;
const ENDS_AFTER = 1.4;

/** Follows the look of a visitor who has one thing in the hand and turns the view to find another. */
export class LookAround<T> {
  /** The visitor looks around now: what is in the hand makes room. */
  on = false;
  /** What the look is on. */
  other: T | null = null;
  private rested = 0;
  private readonly from = new Vector3();
  private readonly before = new Vector3();

  /**
   * Call it every frame, with the direction of the view. `free` is false while nobody turns the view by hand. `find`
   * tells what the view points at. Returns what the visitor takes, in the frame in which that is decided.
   */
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
