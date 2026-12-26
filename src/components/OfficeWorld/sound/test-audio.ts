/** For tests: an audio context without a sound, which remembers what each sound was told and when. */

type Turn = { to: number; at: number; seconds: number };

class Param {
  readonly turns: Turn[] = [];
  value: number;

  constructor(value = 0) {
    this.value = value;
  }

  setValueAtTime(to: number, at: number): this {
    this.turns.push({ to, at, seconds: 0 });
    return this;
  }

  linearRampToValueAtTime = this.setValueAtTime;
  exponentialRampToValueAtTime = this.setValueAtTime;

  setTargetAtTime(to: number, at: number, seconds: number): this {
    this.turns.push({ to, at, seconds });
    return this;
  }

  cancelScheduledValues(from: number): this {
    this.turns.splice(0, Infinity, ...this.turns.filter(({ at }) => at < from));
    return this;
  }
}

const PARAMS = ["gain", "frequency", "Q", "detune", "pan", "playbackRate", "positionX", "positionY", "positionZ"];

/** Every kind of node: its parameters, and the moments at which it starts and stops. */
export class SilentNode {
  readonly kind: string;
  readonly starts: number[] = [];
  readonly stops: number[] = [];
  readonly gain!: Param;

  constructor(kind: string, options: Record<string, unknown> = {}) {
    this.kind = kind;
    for (const name of PARAMS) Object.assign(this, { [name]: new Param(options[name] as number | undefined) });
    made.push(this);
  }

  connect(to: unknown): unknown {
    return to;
  }

  start(at = 0): void {
    this.starts.push(at);
  }

  stop(at = 0): void {
    this.stops.push(at);
  }
}

/** Every node since the last `quiet()`. */
export let made: SilentNode[] = [];
export function quiet(): void {
  made = [];
}

class SilentBuffer {
  readonly duration = 1;
  private readonly data: Float32Array;

  constructor({ length }: { length: number }) {
    this.data = new Float32Array(length);
  }

  getChannelData(): Float32Array {
    return this.data;
  }
}

const KINDS = ["Gain", "BiquadFilter", "Oscillator", "StereoPanner", "Panner", "AudioBufferSource"];
Object.assign(globalThis, {
  AudioParam: Param,
  AudioBuffer: SilentBuffer,
  ...Object.fromEntries(
    KINDS.map((kind) => [
      `${kind}Node`,
      class extends SilentNode {
        constructor(_ctx: unknown, options?: Record<string, unknown>) {
          super(kind, options);
        }
      },
    ]),
  ),
});

/** What a sound needs of the mixer and of the noises. */
export const mixer = { ctx: { currentTime: 0 }, dry: new SilentNode("Gain"), room: new SilentNode("Gain"), hall: new SilentNode("Gain") };
const buffer = new SilentBuffer({ length: 1 });
export const noise = { pink: buffer, white: buffer, brown: buffer, drops: buffer, sill: buffer };
