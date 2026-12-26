/** Keys that fly for as long as they are down. */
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
/** Cmd or the Windows key, and Alt: from their press on, the system may take the keyboard without a word. */
const TAKES_OVER = /^(Meta|Alt)/;
const MODIFIER = /^(Meta|Alt|Control|Shift)/;

function onControl(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("button, a, input, select, textarea") !== null;
}

/**
 * Knows which flight keys are down. A browser does not tell every release: macOS keeps quiet about a letter that is
 * released while Cmd is down, and a menu or a dialog takes the keyboard away. So whatever may hide a release lets go
 * of all keys, and a key that is still down comes back with its next repeat.
 */
export class HeldKeys {
  private readonly down = new Set<string>();
  enabled = false;

  /** `onPress` hears each other key once per press. `page` is the window. */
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
    // A focused button keeps its own keys.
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

  /** Windows does not tell when the first of two Shift keys goes up. */
  private dropShift(): void {
    for (const code of SHIFTS) this.down.delete(code);
  }
}
