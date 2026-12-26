import { Vector3, type Matrix4 } from "three";
import { filter, gain, loop, puff, soon, tone } from "./kit";
import { renderGroove, type Groove } from "./groove";
import { BPM } from "./groove-score";
import { Place, type Mixer } from "./mixer";
import type { Noise } from "./noise";

const DECK = new Vector3(1.81, 0.55, -0.2);
const BEAT = 60 / BPM;
const FADE = 0.16;
const HUSHED = 0.1;
const HUSH = 0.25;

type Playing = {
  level: GainNode;
  sources: AudioScheduledSourceNode[];
  from: number | null;
};

export class Deck {
  private readonly place: Place;
  private groove: Promise<Groove> | null = null;
  private playing: Playing | null = null;
  private readonly out: GainNode;

  constructor(
    private readonly mixer: Mixer,
    private readonly noise: Noise,
  ) {
    this.place = new Place(mixer, { near: 0.55, fall: 1.5, room: 0.1 });
    this.out = gain(mixer.ctx, 1, this.place.input);
  }

  async play(): Promise<void> {
    if (this.playing) return;
    const { noise } = this;
    const { ctx } = this.mixer;
    const at = soon(ctx);
    const level = gain(ctx, 1, this.out);
    const playing: Playing = { level, sources: [], from: null };
    this.playing = playing;
    tone(ctx, level, at, { hz: 96, toHz: 54, peak: 0.2, decay: 0.03 });
    puff(ctx, level, at, { noise: noise.white, hz: 1900, peak: 0.24, attack: 0.001, decay: 0.012 });
    const dust = gain(ctx, 0, level);
    dust.gain.setTargetAtTime(1, at, 0.08);
    playing.sources.push(loop(ctx, noise.crackle, gain(ctx, 0.05, dust)));
    playing.sources.push(loop(ctx, noise.pink, filter(ctx, "highpass", 2600, 0.5, gain(ctx, 0.022, dust))));

    this.groove ??= renderGroove();
    const { buffer, loopStart, loopEnd } = await this.groove;
    if (this.playing !== playing) return;
    const source = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart, loopEnd });
    source.connect(gain(ctx, 1.5, level));
    playing.from = at + BEAT * Math.max(1, Math.ceil((soon(ctx) - at) / BEAT));
    source.start(playing.from);
    playing.sources.push(source);
  }

  beat(): number | null {
    const from = this.playing?.from ?? null;
    if (from === null) return null;
    const { ctx } = this.mixer;
    const late = (ctx as AudioContext).outputLatency || 0;
    const beat = (ctx.currentTime - late - from) / BEAT;
    return beat < 0 ? null : beat;
  }

  hush(on: boolean): void {
    this.out.gain.setTargetAtTime(on ? HUSHED : 1, this.mixer.ctx.currentTime, HUSH);
  }

  stop(asleep = false): void {
    if (!this.playing) return;
    const { level, sources } = this.playing;
    this.playing = null;
    const now = this.mixer.ctx.currentTime;
    if (asleep) {
      level.disconnect();
      for (const source of sources) source.stop();
      return;
    }
    level.gain.setTargetAtTime(0, now, FADE);
    for (const source of sources) source.stop(now + FADE * 8);
  }

  update(ear: Vector3, closed: number, open: number, view: Matrix4, now: number): void {
    const far = ear.distanceTo(DECK);
    this.place.below(Math.max(420, 17_000 * Math.exp(-far / 1.4) * (1 - 0.45 * closed) * (1 - 0.72 * open)), now, 1 - 0.65 * open);
    this.place.move(DECK, view, now);
  }
}
