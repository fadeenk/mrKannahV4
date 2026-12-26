import { filter, gain, pause, pitch } from "./kit";
import { LOOP_SECONDS, writeScore, type Chord, type DrumName, type Hit, type Note } from "./groove-score";
import { random, type Random } from "./noise";

/** The tune has nothing above 12 kHz, so this rate is enough and saves a third of the memory. */
const RATE = 32_000;
/** Echoes that ring on after the last bar, seconds. They are folded into the start of the next round. */
const TAIL = 3;

export type Groove = { buffer: AudioBuffer; loopStart: number; loopEnd: number };

/** Writes a drum once, sample by sample. `t` is seconds since the stroke. */
function stroke(seconds: number, at: (t: number, noise: number) => number, rnd: Random): Float32Array {
  const out = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < out.length; i++) out[i] = at(i / RATE, rnd() * 2 - 1) * Math.min(1, (out.length - i) / 64);
  return out;
}

/** What is left of the noise when its slow part is taken away: simple high-pass filters for the small drums. */
function above(share: number, next: (t: number, bright: number) => number): (t: number, noise: number) => number {
  let a = 0;
  let b = 0;
  return (t, noise) => {
    a += (noise - a) * share;
    const once = noise - a;
    b += (once - b) * share;
    return next(t, once - b);
  };
}

function drumKit(rnd: Random): Record<DrumName, Float32Array> {
  let turn = 0;
  let dull = 0;
  return {
    kick: stroke(0.34, (t, noise) => {
      turn += (47 + 88 * Math.exp(-t / 0.021)) / RATE;
      dull += (noise - dull) * 0.2;
      return Math.sin(2 * Math.PI * turn) * Math.min(1, t / 0.0012) * Math.exp(-t / 0.085) + dull * 0.18 * Math.exp(-t / 0.004);
    }, rnd),
    clap: stroke(0.26, above(0.16, (t, bright) => {
      const hands = [0, 0.011, 0.021].reduce((sum, d) => sum + (t >= d ? Math.exp(-(t - d) / 0.005) : 0), 0);
      return bright * (0.34 * hands + 0.3 * Math.exp(-t / 0.055)) * Math.min(1, t / 0.0008);
    }), rnd),
    rim: stroke(0.07, (t, noise) =>
      (Math.sin(2 * Math.PI * 1710 * t) * 0.4 + Math.sin(2 * Math.PI * 455 * t) * 0.5 + noise * 0.1) *
      Math.exp(-t / 0.009) * Math.min(1, t / 0.0005), rnd),
    hat: stroke(0.09, above(0.62, (t, bright) => bright * 1.6 * Math.exp(-t / 0.014) * Math.min(1, t / 0.0006)), rnd),
    open: stroke(0.3, above(0.62, (t, bright) => bright * 1.4 * Math.exp(-t / 0.062) * Math.min(1, t / 0.0008)), rnd),
    shaker: stroke(0.08, above(0.5, (t, bright) => bright * 1.2 * Math.min(1, t / 0.012) * Math.exp(-Math.max(0, t - 0.012) / 0.013)), rnd),
  };
}

const MIX: Record<DrumName, number> = { kick: 0.48, clap: 0.5, rim: 0.26, hat: 0.3, open: 0.24, shaker: 0.24 };
/** Where each drum stands, 0 left to 1 right. */
const PAN: Record<DrumName, number> = { kick: 0.5, clap: 0.5, rim: 0.3, hat: 0.62, open: 0.62, shaker: 0.34 };

async function playDrums(hits: Record<DrumName, Hit[]>, rnd: Random): Promise<AudioBuffer> {
  const buffer = new AudioBuffer({ length: Math.round((LOOP_SECONDS + TAIL) * RATE), numberOfChannels: 2, sampleRate: RATE });
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  const kit = drumKit(rnd);
  await pause();
  for (const drum of Object.keys(hits) as DrumName[]) {
    const l = MIX[drum] * Math.sqrt(1 - PAN[drum]);
    const r = MIX[drum] * Math.sqrt(PAN[drum]);
    const sample = kit[drum];
    for (const { at, level } of hits[drum]) {
      const start = Math.round(at * RATE);
      for (let i = 0; i < sample.length; i++) {
        left[start + i] += sample[i] * level * l;
        right[start + i] += sample[i] * level * r;
      }
    }
    await pause();
  }
  return buffer;
}

/** The level of one voice that is struck again and again: it always starts from where the last note has got to. */
class Hand {
  private from = 0;
  private since = 0;
  private fall = 1;

  constructor(private readonly param: AudioParam) {
    param.setValueAtTime(0, 0);
  }

  strike(at: number, level: number, attack: number, fall: number): void {
    const now = this.from * Math.exp(-Math.max(0, at - this.since) / this.fall);
    this.param.setValueAtTime(now, at);
    this.param.linearRampToValueAtTime(level, at + attack);
    this.hold(at + attack, level, fall);
  }

  /** Lets the note go at `at`: from there it falls faster. */
  damp(at: number, fall: number): void {
    this.hold(at, this.from * Math.exp(-Math.max(0, at - this.since) / this.fall), fall);
  }

  private hold(at: number, level: number, fall: number): void {
    this.param.setTargetAtTime(0, at, fall);
    this.from = level;
    this.since = at;
    this.fall = fall;
  }
}

function playChords(ctx: OfflineAudioContext, to: AudioNode, chords: readonly Chord[]): void {
  // Two sets of five electric-piano voices take turns, so a chord may ring under the next one.
  const sets = [0, 1].map(() =>
    chords[0].notes.map((_, i) => {
      const side = new StereoPannerNode(ctx, { pan: (i - 2) * 0.22 });
      side.connect(to);
      const level = gain(ctx, 0, side);
      const string = new OscillatorNode(ctx, { frequency: 220 });
      string.connect(level);
      const tine = new OscillatorNode(ctx, { frequency: 220 });
      const bite = gain(ctx, 0, string.frequency);
      tine.connect(bite);
      string.start();
      tine.start();
      return { string, tine, level: new Hand(level.gain), bite: new Hand(bite.gain) };
    }),
  );
  chords.forEach(({ at, notes, level, seconds }, n) => {
    notes.forEach((midi, i) => {
      const voice = sets[n % 2][i];
      const hz = pitch(midi);
      const start = at + i * 0.004;
      voice.string.frequency.setValueAtTime(hz, start);
      voice.tine.frequency.setValueAtTime(hz * 2.001, start);
      voice.level.strike(start, 0.14 * level, 0.006, 0.6);
      voice.level.damp(start + seconds, 0.07);
      voice.bite.strike(start, hz * 2.1 * level, 0.004, 0.19);
    });
  });
}

function playLine(ctx: OfflineAudioContext, to: AudioNode, notes: readonly Note[], sound: { type: OscillatorType; level: number; fall: number; glide: number }): void {
  const level = gain(ctx, 0, to);
  const osc = new OscillatorNode(ctx, { type: sound.type, frequency: pitch(notes[0].midi) });
  osc.connect(level);
  osc.start();
  const hand = new Hand(level.gain);
  notes.forEach(({ at, midi, level: force, seconds }, i) => {
    osc.frequency.setTargetAtTime(pitch(midi), at, sound.glide);
    hand.strike(at, sound.level * force, 0.007, sound.fall);
    // One voice: the next note may not start before this one has let go.
    hand.damp(Math.min(at + seconds, (notes[i + 1]?.at ?? Infinity) - 0.005), 0.035);
  });
}

/** Renders the loop once, away from the page's own thread. */
export async function renderGroove(): Promise<Groove> {
  const rnd = random(64);
  const score = writeScore(rnd);
  const ctx = new OfflineAudioContext(2, Math.round((LOOP_SECONDS + TAIL) * RATE), RATE);

  const master = filter(ctx, "highpass", 34, 0.6);
  const tape = new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i / 512 - 1) * 1.35)) / 1.2) });
  master.connect(tape);
  tape.connect(filter(ctx, "lowpass", 9500, 0.5, ctx.destination));

  const drums = new AudioBufferSourceNode(ctx, { buffer: await playDrums(score.drums, rnd) });
  drums.connect(master);
  drums.start();

  // Everything but the drums steps back for each kick.
  const duck = gain(ctx, 1, master);
  for (const { at, level } of score.drums.kick) {
    duck.gain.setTargetAtTime(1 - 0.6 * level, at, 0.006);
    duck.gain.setTargetAtTime(1, at + 0.045, 0.085);
  }
  playLine(ctx, filter(ctx, "lowpass", 390, 0.8, duck), score.bass, { type: "sawtooth", level: 0.22, fall: 0.6, glide: 0.008 });

  const echo = new DelayNode(ctx, { delayTime: (LOOP_SECONDS / 256) * 3, maxDelayTime: 1 });
  const again = gain(ctx, 0.36, echo);
  echo.connect(filter(ctx, "lowpass", 1900, 0.4, again));
  echo.connect(gain(ctx, 0.4, duck));

  const keys = filter(ctx, "lowpass", 3600, 0.4, duck);
  playChords(ctx, keys, score.chords);
  keys.connect(gain(ctx, 0.3, echo));
  const lead = gain(ctx, 1, duck);
  playLine(ctx, lead, score.lead, { type: "sine", level: 0.15, fall: 0.28, glide: 0.004 });
  playLine(ctx, filter(ctx, "lowpass", 3800, 0.4, lead), score.lead, { type: "sawtooth", level: 0.06, fall: 0.12, glide: 0.004 });
  lead.connect(gain(ctx, 0.6, echo));

  const buffer = await ctx.startRendering();
  const round = Math.round(LOOP_SECONDS * RATE);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; round + i < data.length; i++) data[round + i] += data[i];
  }
  // The first round starts clean at zero. Every later one starts past the tail, which already holds its first bars.
  return { buffer, loopStart: buffer.duration - LOOP_SECONDS, loopEnd: buffer.duration };
}
