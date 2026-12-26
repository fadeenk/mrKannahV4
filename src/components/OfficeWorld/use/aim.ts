import { Ray, Vector2, Vector3 } from "three";
import type { LensCamera } from "../render/lens.ts";

const FINGER_SLACK = 0.045;
const MOUSE_SLACK = 0.014;

const middle = new Vector2();
const pointed = new Vector3();

export class Aim {
  readonly ray = new Ray();
  free = false;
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

  readonly toMiddle = (): void => {
    this.free = false;
  };

  private readonly onMove = (e: PointerEvent): void => {
    this.free = e.pointerType === "mouse" && e.buttons === 0 && document.pointerLockElement === null;
    if (!this.free) return;
    this.moved = true;
    const box = this.surface.getBoundingClientRect();
    this.at.set(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2, 0.5);
  };

  takeMove(): boolean {
    const { moved } = this;
    this.moved = false;
    return moved && this.free;
  }

  update(): void {
    const { camera, ray } = this;
    ray.origin.setFromMatrixPosition(camera.matrixWorld);
    if (this.free) ray.direction.copy(camera.toFlat(pointed.copy(this.at)).unproject(camera)).sub(ray.origin).normalize();
    else ray.direction.set(0, 0, -1).transformDirection(camera.matrixWorld);
  }

  middle(): { x: number; y: number } {
    return this.camera.middle(middle);
  }

  hand(over: boolean): void {
    const cursor = over && this.free ? "pointer" : "";
    if (this.surface.style.cursor !== cursor) this.surface.style.cursor = cursor;
  }

  dispose(): void {
    this.stop.abort();
    this.surface.style.cursor = "";
  }
}
