import type { PieceName } from "../show/programme.ts";
import { BEAT, SILENCE } from "../show/show-score.ts";
import { CALM_TUNE, SHOW_TUNE, type Note } from "../show/show-tune.ts";
import { Dial, filter, gain, loop, pitch, puff, tone } from "./kit";
import type { Mixer } from "./mixer";
import type { Noise } from "./noise";

/** The music of the fountains and the noise of their water, on the clock of the water. */

/** Notes are written this far ahead, seconds: a frame may be late, and the visitor may leave at any moment. */
const AHEAD = 0.4;
/** The water and the music may drift this far apart, seconds, before the music finds its place again. */
const DRIFT = 0.09;
/** Time constant of the end of a show that the visitor left, seconds. */
const LEAVES = 0.09;

/** Metres to the fountains: at the lake, and where the music is half as loud. */
const NEAR = 82;
const HALF_AS_LOUD = 240;
/** The water carries less far than the music. */
const WATER_HALF = 70;
/** Loudness of the music and of the water at the lake. */
const MUSIC = 0.62;
const WATER = 0.36;
/** How much of the music the hall answers. */
const RINGS = 0.42;

const TUNES: Partial<Record<PieceName, readonly Note[]>> = { show: SHOW_TUNE, calm: CALM_TUNE };

/** What the ear knows of the fountains. */
export type Fountains = { piece: PieceName; seconds: number; rush: number };

/** One piece of music from its first note to its last. Everything it starts is on its own bus and ends with it. */
class Playing {
  private readonly bus: GainNode;
  private readonly sources: AudioScheduledSourceNode[] = [];
  private readonly sides = new Map<number, AudioNode>();
  private readonly echo: GainNode;
  private next = 0;
  /** When the piece began, on the audio clock, and how far it was when the ear last heard of it, seconds. */
  private began: number;
  heard = 0;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly noise: Noise,
    to: { dry: AudioNode; hall: AudioNode },
    readonly piece: PieceName,
    private readonly tune: readonly Note[],
    began: number,
    now: number,
  ) {
    this.bus = gain(ctx, 1, to.dry);
    this.echo = gain(ctx, 1, to.hall);
    this.bus.connect(this.echo);
    this.began = began;
    this.hush(now);
  }

  /** The hall hears nothing just before the silent beat, or its echo would fill that beat. */
  private hush(now: number): void {
    if (this.piece !== "show") return;
    const level = this.echo.gain;
    level.cancelScheduledValues(0);
    // The ear may come back in the middle of the piece, before that beat or after it.
    level.setTargetAtTime(1, now, 0.004);
    level.setTargetAtTime(0, Math.max(now, this.began + (SILENCE[0] - 1.7) * BEAT), 0.12);
    level.setTargetAtTime(1, Math.max(now, this.began + SILENCE[1] * BEAT - 0.02), 0.004);
  }

  /** Writes the notes that come soon. One that is past, after a mute for example, stays silent. */
  write(seconds: number, now: number): void {
    this.heard = seconds;
    const began = now - seconds;
    if (Math.abs(began - this.began) > DRIFT) {
      this.began = began;
      this.hush(now);
    }
    for (; this.next < this.tune.length; this.next++) {
      const note = this.tune[this.next];
      const at = this.began + note.at * BEAT;
      if (at > now + AHEAD) return;
      if (at >= now) this.play(note, at);
    }
  }

  stop(now: number): void {
    this.bus.gain.setTargetAtTime(0, now, LEAVES);
    for (const source of this.sources) source.stop(now + LEAVES * 9);
  }

  private osc(type: OscillatorType, hz: number, detune: number, to: AudioNode, at: number, until: number): OscillatorNode {
    const osc = new OscillatorNode(this.ctx, { type, frequency: hz, detune });
    osc.connect(to);
    osc.start(at);
    osc.stop(until);
    this.sources.push(osc);
    return osc;
  }

  /** Comes, stays and goes: a bow or a breath. Returns where the tone goes in and when it is over. */
  private breath(to: AudioNode, at: number, seconds: number, peak: number, attack: number, release: number): { level: GainNode; over: number } {
    const level = gain(this.ctx, 0, to);
    const ends = at + seconds;
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(peak, at + Math.min(attack, seconds * 0.7));
    level.gain.setTargetAtTime(peak * 0.82, at + Math.min(attack, seconds * 0.7), 0.6);
    level.gain.setTargetAtTime(0, ends, release);
    return { level, over: ends + release * 7 };
  }

  private side(pan: number): AudioNode {
    const known = this.sides.get(pan);
    if (known) return known;
    const node = new StereoPannerNode(this.ctx, { pan: Math.max(-1, Math.min(1, pan)) });
    node.connect(this.bus);
    this.sides.set(pan, node);
    return node;
  }

  private play({ who, at: _, long, midi, loud }: Note, at: number): void {
    const { ctx, noise, bus } = this;
    const seconds = long * BEAT;
    const [first = 0] = midi;
    switch (who) {
      case "strings": {
        // Each note sits on both sides, a hair apart in pitch: that makes few strings a wide section.
        for (const [side, detune] of [[-0.75, -8], [0.75, 5]] as const) {
          const { level, over } = this.breath(this.side(side), at, seconds, 0.066 * loud ** 1.2, 0.55 - 0.4 * loud, 0.16);
          const bow = filter(ctx, "lowpass", 500 + 900 * loud, 0.5, level);
          bow.frequency.setTargetAtTime(700 + 2900 * loud ** 1.5, at, 0.35);
          midi.forEach((note, i) => this.osc("sawtooth", pitch(note), detune + i, bow, at, over));
        }
        return;
      }
      case "lead": {
        const { level, over } = this.breath(bus, at, seconds, 0.11 * loud, 0.09, 0.13);
        const bow = filter(ctx, "lowpass", 1300 + 2400 * loud, 0.6, level);
        const hz = pitch(first);
        const shake = gain(ctx, 0);
        shake.gain.setTargetAtTime(11, at + 0.22, 0.25);
        this.osc("sine", 5.4, 0, shake, at, over);
        for (const [detune, type, share] of [[-6, "sawtooth", 0.5], [6, "sawtooth", 0.5], [0, "triangle", 0.7]] as const)
          shake.connect(this.osc(type, hz, detune, gain(ctx, share, bow), at, over).detune);
        // The low strings double it, which makes it broad.
        shake.connect(this.osc("sawtooth", hz / 2, 3, gain(ctx, 0.34 * loud, bow), at, over).detune);
        return;
      }
      case "horn": {
        const { level, over } = this.breath(this.side(-0.25), at, seconds, 0.15 * loud, 0.13, 0.14);
        const bell = filter(ctx, "lowpass", 420, 0.7, level);
        bell.frequency.setTargetAtTime(640 + 900 * loud, at, 0.12);
        this.osc("sawtooth", pitch(first), -4, gain(ctx, 0.6, bell), at, over);
        this.osc("triangle", pitch(first), 3, gain(ctx, 0.8, bell), at, over);
        return;
      }
      case "bass": {
        const { level, over } = this.breath(bus, at, seconds, 0.145 * loud, 0.09, 0.12);
        this.osc("sine", pitch(first), 0, level, at, over);
        this.osc("triangle", pitch(first + 12), 4, gain(ctx, 0.4, level), at, over);
        this.osc("sawtooth", pitch(first), -4, filter(ctx, "lowpass", 320, 0.5, gain(ctx, 0.3, level)), at, over);
        return;
      }
      case "harp": {
        const to = this.side(Math.round((first - 74) / 9) / 4);
        const hz = pitch(first);
        const decay = Math.min(long < 1 ? 0.06 : 0.42, 10 / (first - 24));
        tone(ctx, to, at, { type: "triangle", hz, peak: 0.115 * loud, attack: 0.003, decay });
        tone(ctx, to, at, { hz: hz * 2.003, peak: 0.05 * loud, attack: 0.002, decay: decay * 0.35 });
        return;
      }
      case "bell": {
        const hz = pitch(first);
        const to = this.side(0.15);
        tone(ctx, to, at, { hz, peak: 0.15 * loud, attack: 0.004, decay: 0.7 });
        tone(ctx, to, at, { hz: hz * 2.004, peak: 0.045 * loud, attack: 0.002, decay: 0.4 });
        tone(ctx, to, at, { hz: hz * 5.41, peak: 0.012 * loud, attack: 0.001, decay: 0.08 });
        return;
      }
      case "drum": {
        const hz = pitch(first);
        const rolled = long < 1;
        tone(ctx, bus, at, { hz: hz * 1.25, toHz: hz, slide: 0.03, peak: 0.42 * loud, attack: 0.004, decay: rolled ? 0.1 : 0.34 });
        tone(ctx, bus, at, { hz: hz * 1.5, peak: 0.13 * loud, attack: 0.003, decay: rolled ? 0.06 : 0.2 });
        tone(ctx, bus, at, { hz: hz * 2.44, peak: 0.05 * loud, attack: 0.002, decay: 0.09 });
        puff(ctx, bus, at, { noise: noise.pink, type: "lowpass", hz: 700, toHz: 200, slide: 0.03, q: 0.4, peak: 0.3 * loud, decay: 0.035 });
        return;
      }
      case "swell": {
        const level = gain(ctx, 0, bus);
        level.gain.setValueAtTime(0.0004, at);
        level.gain.exponentialRampToValueAtTime(0.13 * loud, at + seconds);
        level.gain.setTargetAtTime(0, at + seconds, 0.035);
        const metal = filter(ctx, "highpass", 3400, 0.5, level);
        metal.frequency.linearRampToValueAtTime(5200, at + seconds);
        const hiss = loop(ctx, noise.pink, metal, 1.3);
        hiss.stop(at + seconds + 0.4);
        this.sources.push(hiss);
        return;
      }
      case "crash": {
        puff(ctx, this.side(0.3), at, { noise: noise.white, type: "highpass", hz: 4200, toHz: 6800, slide: 0.8, q: 0.4, peak: 0.13 * loud, attack: 0.003, decay: 0.55 });
        puff(ctx, this.side(-0.3), at, { noise: noise.pink, type: "bandpass", hz: 3100, q: 0.5, peak: 0.16 * loud, attack: 0.004, decay: 0.3 });
        return;
      }
      case "shot": {
        puff(ctx, bus, at, { noise: noise.brown, type: "lowpass", hz: 240, toHz: 70, slide: 0.09, q: 0.7, peak: 0.75 * loud, attack: 0.006, decay: 0.13 });
        puff(ctx, bus, at + 0.012, { noise: noise.pink, type: "bandpass", hz: 900, toHz: 2600, slide: 0.25, q: 0.4, peak: 0.13 * loud, attack: 0.03, decay: 0.24 });
      }
    }
  }
}

export class FountainSound {
  private readonly music: { dry: AudioNode; hall: AudioNode };
  private readonly volumes: readonly Dial[];
  private readonly clear: Dial;
  private readonly roar: Dial;
  private readonly hiss: Dial;
  private playing: Playing | null = null;

  constructor(
    private readonly mixer: Mixer,
    private readonly noise: Noise,
  ) {
    const { ctx, dry, hall } = mixer;
    // Air and distance take the brightness first.
    const air = filter(ctx, "lowpass", 16_000, 0.4);
    air.connect(dry);
    const heard = gain(ctx, 0, air);
    const rings = gain(ctx, 0, gain(ctx, RINGS, hall));
    this.music = { dry: heard, hall: rings };
    this.volumes = [new Dial(heard.gain, 0.12), new Dial(rings.gain, 0.12)];
    this.clear = new Dial(air.frequency, 0.2, true);

    // Falling water: a broad roar, and the fine hiss of its drops.
    const roar = gain(ctx, 0, dry);
    loop(ctx, noise.pink, filter(ctx, "lowpass", 1100, 0.3, filter(ctx, "highpass", 90, 0.4, roar)), 1.7);
    const hiss = gain(ctx, 0, dry);
    loop(ctx, noise.pink, filter(ctx, "highpass", 1900, 0.4, filter(ctx, "highshelf", 7000, 0.5, hiss)), 3.9);
    this.roar = new Dial(roar.gain, 0.16);
    this.hiss = new Dial(hiss.gain, 0.12);
  }

  /** `away`: metres from the ear to the fountains. `open`: how far outdoors the ear is, 0 to 1. */
  update({ piece, seconds, rush }: Fountains, away: number, open: number, now: number): void {
    const far = Math.max(0, away - NEAR);
    for (const volume of this.volumes) volume.set((MUSIC * open) / (1 + far / HALF_AS_LOUD), now);
    this.clear.set(1800 + 14_000 / (1 + far / 60), now);
    const water = (WATER * open * rush) / (1 + far / WATER_HALF);
    this.roar.set(water, now);
    this.hiss.set(water * 0.7 * Math.max(0, 1 - far / 200) * rush, now);

    const tune = TUNES[piece];
    // A muted ear does not hear that a piece ends. The same one may have begun again meanwhile.
    if (this.playing && (this.playing.piece !== piece || seconds < this.playing.heard)) {
      this.playing.stop(now);
      this.playing = null;
    }
    if (!tune) return;
    this.playing ??= new Playing(this.mixer.ctx, this.noise, this.music, piece, tune, now - seconds, now);
    this.playing.write(seconds, now);
  }
}
