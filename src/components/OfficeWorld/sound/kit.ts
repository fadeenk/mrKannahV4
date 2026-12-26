const AHEAD = 0.01;

export function soon(ctx: BaseAudioContext): number {
  return ctx.currentTime + AHEAD;
}

export function gain(ctx: BaseAudioContext, value: number, to?: AudioNode | AudioParam): GainNode {
  const node = new GainNode(ctx, { gain: value });
  if (to instanceof AudioParam) node.connect(to);
  else if (to) node.connect(to);
  return node;
}

export function filter(
  ctx: BaseAudioContext,
  type: BiquadFilterType,
  frequency: number,
  Q: number,
  to?: AudioNode,
): BiquadFilterNode {
  const node = new BiquadFilterNode(ctx, { type, frequency, Q });
  if (to) node.connect(to);
  return node;
}

export function loop(ctx: BaseAudioContext, buffer: AudioBuffer, to: AudioNode, offset = 0, rate = 1): AudioBufferSourceNode {
  const source = new AudioBufferSourceNode(ctx, { buffer, loop: true, playbackRate: rate });
  source.connect(to);
  source.start(ctx.currentTime, offset % buffer.duration);
  return source;
}

export class Dial {
  private last = Number.NaN;

  constructor(
    private readonly param: AudioParam,
    private readonly seconds = 0.06,
    coarse = false,
  ) {
    if (coarse) param.automationRate = "k-rate";
  }

  set(value: number, at: number): void {
    if (Math.abs(value - this.last) <= Math.abs(this.last) * 0.002 + 1e-5) return;
    if (Number.isNaN(this.last)) this.param.setValueAtTime(value, at);
    else this.param.setTargetAtTime(value, at, this.seconds);
    this.last = value;
  }
}

const SILENT_AFTER = 8;

export type Tone = {
  type?: OscillatorType;
  hz: number;
  toHz?: number;
  slide?: number;
  peak: number;
  attack?: number;
  decay: number;
};

export function tone(ctx: BaseAudioContext, to: AudioNode, at: number, sound: Tone): void {
  const { type = "sine", hz, toHz = hz, slide = 0.03, peak, attack = 0.002, decay } = sound;
  const osc = new OscillatorNode(ctx, { type, frequency: hz });
  if (toHz !== hz) osc.frequency.setValueAtTime(hz, at).setTargetAtTime(toHz, at, slide);
  osc.connect(struck(ctx, to, at, peak, attack, decay));
  osc.start(at);
  osc.stop(at + attack + decay * SILENT_AFTER);
}

export type Puff = {
  noise: AudioBuffer;
  type?: BiquadFilterType;
  hz: number;
  toHz?: number;
  slide?: number;
  q?: number;
  peak: number;
  attack?: number;
  decay: number;
};

export function puff(ctx: BaseAudioContext, to: AudioNode, at: number, sound: Puff): void {
  const { noise, type = "bandpass", hz, toHz = hz, slide = 0.05, q = 0.8, peak, attack = 0.002, decay } = sound;
  const band = filter(ctx, type, hz, q, struck(ctx, to, at, peak, attack, decay));
  if (toHz !== hz) band.frequency.setValueAtTime(hz, at).setTargetAtTime(toHz, at, slide);
  const source = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true });
  source.connect(band);
  source.start(at, Math.random() * noise.duration);
  source.stop(at + attack + decay * SILENT_AFTER);
}

function struck(ctx: BaseAudioContext, to: AudioNode, at: number, peak: number, attack: number, decay: number): GainNode {
  const level = gain(ctx, 0, to);
  level.gain.setValueAtTime(0, at);
  level.gain.linearRampToValueAtTime(peak, at + attack);
  level.gain.setTargetAtTime(0, at + attack, decay);
  return level;
}

export const pause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

export function pitch(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}
