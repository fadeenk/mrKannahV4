import type { Pilot } from "../sim/drone.ts";
import type { Look } from "./feature";
import { HeldKeys } from "./held-keys";
import { onFingersLost, pushStick, STICK_REACH, turnStick, underLeftThumb, type Stick } from "./stick";

const MOUSE_TURN = 0.0021;
const DRAG_TURN = 0.0042;
const KEY_TURN = 1.7;
const CLICK_SLOP = 6;
const TAP_SLOP = 12;
const TAP_TIME = 450;

type Handlers = {
  onClick: (at: { x: number; y: number } | null) => void;
  onUse: () => void;
  onLamp: () => void;
  onReset: () => void;
  onLock: (locked: boolean) => void;
};

type Press = {
  touch: boolean;
  startX: number;
  startY: number;
  since: number;
  x: number;
  y: number;
  strayed: number;
  stick: { x: number; y: number } | null;
};

export class PilotInput {
  private readonly keys: HeldKeys;
  private readonly presses = new Map<number, Press>();
  private yaw = 0;
  private pitch = 0;
  private touched = false;
  private readonly stop = new AbortController();

  constructor(
    private readonly surface: HTMLElement,
    private readonly stick: Stick,
    private readonly handlers: Handlers,
  ) {
    const { signal } = this.stop;
    this.keys = new HeldKeys(window, signal, this.onKey);
    window.addEventListener("pointerdown", (e) => (this.touched = e.pointerType !== "mouse"), { signal, capture: true });
    onFingersLost(this.letGo, signal);
    window.addEventListener("contextmenu", this.dropMouse, { signal, capture: true });
    surface.addEventListener("pointerdown", this.onPointerDown, { signal });
    surface.addEventListener("pointermove", this.onPointerMove, { signal });
    surface.addEventListener("pointerup", this.onPointerUp, { signal });
    surface.addEventListener("pointercancel", (e) => this.lift(e.pointerId), { signal });
    surface.addEventListener("lostpointercapture", (e) => this.lift(e.pointerId), { signal });
    surface.addEventListener("touchstart", (e) => e.preventDefault(), { signal, passive: false });
    document.addEventListener("pointerlockchange", () => handlers.onLock(this.locked), { signal });
  }

  get enabled(): boolean {
    return this.keys.enabled;
  }

  set enabled(on: boolean) {
    this.keys.enabled = on;
  }

  get locked(): boolean {
    return document.pointerLockElement === this.surface;
  }

  lock(): void {
    if (this.locked || this.touched || !window.matchMedia("(pointer: fine)").matches) return;
    try {
      const asked = this.surface.requestPointerLock() as Promise<void> | undefined;
      asked?.catch(() => undefined);
    } catch {}
  }

  read(): Pilot {
    if (!this.enabled) return { forward: 0, right: 0, up: 0, boost: false };
    const held = (...codes: string[]): number => (codes.some((c) => this.keys.held(c)) ? 1 : 0);
    const { stick } = this;
    const pilot = {
      forward: held("KeyW", "ArrowUp") - held("KeyS", "ArrowDown") + stick.forward,
      right: held("KeyD") - held("KeyA") + stick.right,
      up: held("Space") - held("KeyC") + stick.up,
      boost: held("ShiftLeft", "ShiftRight") === 1 || stick.boost,
    };
    if (stick.boost && pilot.forward === 0 && pilot.right === 0 && pilot.up === 0) pilot.forward = 1;
    return pilot;
  }

  takeLook(delta: number): Look {
    const turn = (this.keys.held("ArrowLeft") ? 1 : 0) - (this.keys.held("ArrowRight") ? 1 : 0);
    const { stick } = this;
    const look = { yaw: this.yaw + stick.yaw + turn * KEY_TURN * delta, pitch: this.pitch + stick.pitch };
    this.yaw = this.pitch = stick.yaw = stick.pitch = 0;
    return this.enabled ? look : { yaw: 0, pitch: 0 };
  }

  private readonly onKey = (code: string): void => {
    if (code === "KeyR") this.handlers.onReset();
    if (code === "KeyE") this.handlers.onUse();
    if (code === "KeyF") this.handlers.onLamp();
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (!this.enabled || e.button !== 0) return;
    const touch = e.pointerType !== "mouse";
    const { clientX: x, clientY: y } = e;
    const box = this.surface.getBoundingClientRect();
    const free = ![...this.presses.values()].some((p) => p.stick);
    const flies = touch && free && underLeftThumb(x - box.left, y - box.top, box.width, box.height);
    this.presses.set(e.pointerId, {
      touch,
      startX: x,
      startY: y,
      since: e.timeStamp,
      x,
      y,
      strayed: 0,
      stick: flies ? { x, y } : null,
    });
    if (flies) this.stick.onThumb?.({ x, y, dx: 0, dy: 0 });
    if (!this.locked) this.surface.setPointerCapture(e.pointerId);
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.enabled) return;
    if (this.locked && e.pointerType === "mouse") {
      this.yaw -= e.movementX * MOUSE_TURN;
      this.pitch -= e.movementY * MOUSE_TURN;
      return;
    }
    const p = this.presses.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    p.strayed = Math.max(p.strayed, Math.hypot(p.x - p.startX, p.y - p.startY));
    if (p.stick) this.fly(p, p.stick);
    else if (p.touch) turnStick(this.stick, dx, dy);
    else {
      this.yaw += dx * DRAG_TURN;
      this.pitch += dy * DRAG_TURN;
    }
  };

  private fly(p: Press, middle: { x: number; y: number }): void {
    let dx = p.x - middle.x;
    let dy = p.y - middle.y;
    const past = Math.hypot(dx, dy) / STICK_REACH;
    if (past > 1) {
      middle.x += dx - dx / past;
      middle.y += dy - dy / past;
      dx /= past;
      dy /= past;
    }
    Object.assign(this.stick, pushStick(dx, dy));
    this.stick.onThumb?.({ x: middle.x, y: middle.y, dx, dy });
  }

  private lift(id: number): Press | undefined {
    const p = this.presses.get(id);
    this.presses.delete(id);
    if (p?.stick) {
      this.stick.forward = this.stick.right = 0;
      this.stick.onThumb?.(null);
    }
    return p;
  }

  private readonly letGo = (): void => {
    this.keys.letGo();
    for (const id of [...this.presses.keys()]) this.lift(id);
  };

  private readonly dropMouse = (): void => {
    for (const [id, { touch }] of [...this.presses]) if (!touch) this.lift(id);
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    const p = this.lift(e.pointerId);
    if (!this.enabled || !p || p.strayed > (p.touch ? TAP_SLOP : CLICK_SLOP)) return;
    if (p.touch && e.timeStamp - p.since > TAP_TIME) return;
    if (this.locked && !p.touch) {
      this.handlers.onClick(null);
      return;
    }
    const box = this.surface.getBoundingClientRect();
    this.handlers.onClick({
      x: ((e.clientX - box.left) / box.width) * 2 - 1,
      y: 1 - ((e.clientY - box.top) / box.height) * 2,
    });
  };

  dispose(): void {
    if (this.locked) document.exitPointerLock();
    this.letGo();
    this.stop.abort();
  }
}
