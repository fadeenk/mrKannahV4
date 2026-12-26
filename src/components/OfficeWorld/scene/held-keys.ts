export const FLIGHT_KEYS: ReadonlySet<string> = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "KeyC",
  "Space",
  "ShiftLeft",
  "ShiftRight",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
]);

const SHIFTS = ["ShiftLeft", "ShiftRight"] as const;
const TAKES_OVER = /^(Meta|Alt)/;
const MODIFIER = /^(Meta|Alt|Control|Shift)/;

function onControl(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("button, a, input, select, textarea") !== null;
}

export class HeldKeys {
  private readonly down = new Set<string>();
  enabled = false;

  constructor(
    page: EventTarget,
    signal: AbortSignal,
    onPress: (code: string) => void,
    isControl: (target: EventTarget | null) => boolean = onControl,
  ) {
    page.addEventListener("keydown", (e) => this.press(e as KeyboardEvent, onPress, isControl), { signal });
    page.addEventListener("keyup", (e) => this.release(e as KeyboardEvent), { signal });
    page.addEventListener("contextmenu", this.letGo, { signal, capture: true });
  }

  held(code: string): boolean {
    return this.down.has(code);
  }

  readonly letGo = (): void => this.down.clear();

  private press(e: KeyboardEvent, onPress: (code: string) => void, isControl: (target: EventTarget | null) => boolean): void {
    if (!this.enabled) return;
    if (!e.shiftKey) this.dropShift();
    const combined = e.ctrlKey || e.metaKey || e.altKey;
    if (TAKES_OVER.test(e.code) || (combined && !MODIFIER.test(e.code))) this.letGo();
    if (combined) return;
    if ((e.code === "Space" || e.code === "Enter") && isControl(e.target)) return;
    if (!FLIGHT_KEYS.has(e.code)) {
      if (!e.repeat) onPress(e.code);
      return;
    }
    e.preventDefault();
    this.down.add(e.code);
  }

  private release(e: KeyboardEvent): void {
    this.down.delete(e.code);
    if (!e.shiftKey) this.dropShift();
  }

  private dropShift(): void {
    for (const code of SHIFTS) this.down.delete(code);
  }
}
