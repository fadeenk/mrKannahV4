import { Ray, Vector2, Vector3 } from "three";
import type { LensCamera } from "../render/lens.ts";

/** How far beside a thing a press may land, radians: a hand's breadth of pixels for a finger, a few for a mouse. */
const FINGER_SLACK = 0.045;
const MOUSE_SLACK = 0.014;

const middle = new Vector2();
const pointed = new Vector3();

/** What the visitor points with: the free mouse while it moves over the view, or else the middle of the view. */
export class Aim {
  /** The line of this frame from the eye through what the visitor points with. */
  readonly ray = new Ray();
  /** The free mouse points, not the middle of the view. */
  free = false;
  /** How far beside a thing the last press may have landed, radians. */
  slack = MOUSE_SLACK;
  private readonly at = new Vector3();
  private moved = false;
  private readonly stop = new AbortController();
  private readonly surface: HTMLElement;
  private readonly camera: LensCamera;

  constructor(surface: HTMLElement, camera: LensCamera) {
    this.surface = surface;
    this.camera = camera;
    const { signal } = this.stop;
    surface.addEventListener("pointermove", this.onMove, { signal });
    surface.addEventListener("pointerleave", this.toMiddle, { signal });
    surface.addEventListener(
      "pointerdown",
      (e) => (this.slack = e.pointerType === "mouse" ? MOUSE_SLACK : FINGER_SLACK),
      { signal, capture: true },
    );
    document.addEventListener("pointerlockchange", this.toMiddle, { signal });
  }

  /** The visitor flies or turns the view: from now on its middle counts, until the free mouse moves again. */
  readonly toMiddle = (): void => {
    this.free = false;
  };

  private readonly onMove = (e: PointerEvent): void => {
    // A drag turns the view, and a held mouse has no place on it.
    this.free = e.pointerType === "mouse" && e.buttons === 0 && document.pointerLockElement === null;
    if (!this.free) return;
    this.moved = true;
    const box = this.surface.getBoundingClientRect();
    this.at.set(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2, 0.5);
  };

  /** Whether the free mouse moved since the last call. */
  takeMove(): boolean {
    const { moved } = this;
    this.moved = false;
    return moved && this.free;
  }

  /** Call it once per frame, when the camera stands. */
  update(): void {
    const { camera, ray } = this;
    ray.origin.setFromMatrixPosition(camera.matrixWorld);
    if (this.free) ray.direction.copy(camera.toFlat(pointed.copy(this.at)).unproject(camera)).sub(ray.origin).normalize();
    // Not the middle of the window: an open panel moves the picture aside.
    else ray.direction.set(0, 0, -1).transformDirection(camera.matrixWorld);
  }

  /** Where the middle of the view is in the window, -1..1 with Y up. The result is overwritten by the next call. */
  middle(): { x: number; y: number } {
    return this.camera.middle(middle);
  }

  /** Shows the hand over a thing that a click would use. */
  hand(over: boolean): void {
    const cursor = over && this.free ? "pointer" : "";
    if (this.surface.style.cursor !== cursor) this.surface.style.cursor = cursor;
  }

  dispose(): void {
    this.stop.abort();
    this.surface.style.cursor = "";
  }
}
