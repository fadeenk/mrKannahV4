import { filter, gain, loop, pitch } from "./kit";
import type { Mixer } from "./mixer";
import type { Noise } from "./noise";

/** Seconds from the first breath to the full choir, and the time constant of its end. */
const RISE = 5;
const LEAVE = 1.5;
/** Seconds that a chord stays, and how many follow each other: longer than the dragon ever flies. */
const CHORD = 7;
const CHORD_COUNT = 15;

/** F, then slowly through B flat, D minor and C and home again. Five voices, low to high. */
const CHORDS = [
  [41, 53, 60, 65, 69],
  [41, 53, 58, 65, 70],
  [38, 53, 57, 65, 69],
  [36, 52, 60, 64, 67],
  [41, 53, 60, 65, 72],
];
/** Resonances of an open mouth that closes a little: "ah" to "oh". Hz, sharpness, share. */
const MOUTH = [
  { ah: 760, oh: 480, q: 2.6, share: 0.8 },
  { ah: 1180, oh: 860, q: 4, share: 0.6 },
  { ah: 2600, oh: 2450, q: 6, share: 0.2 },
];

/**
 * The dragon of light: a floor that swells and a choir over it. The choir comes from `head`, where the dragon is, and
 * from the hall all around. Returns the function that lets it go.
 */
export function startChoir(mixer: Mixer, noise: Noise, head: AudioNode, at: number): () => void {
  const { ctx } = mixer;
  const out = gain(ctx, 0, head);
  out.connect(gain(ctx, 0.5, mixer.hall));
  out.gain.setValueAtTime(0, at);
  out.gain.setTargetAtTime(1, at, RISE / 3);

  const running: AudioScheduledSourceNode[] = [];
  const start = (hz: number, type: OscillatorType, to: AudioNode, detune = 0): OscillatorNode => {
    const osc = new OscillatorNode(ctx, { type, frequency: hz, detune });
    osc.connect(to);
    osc.start(at);
    running.push(osc);
    return osc;
  };

  const chest = filter(ctx, "lowpass", 420, 0.4, gain(ctx, 0.2, out));
  const throat = gain(ctx, 1, chest);
  for (const { ah, oh, q, share } of MOUTH) {
    const band = filter(ctx, "bandpass", oh, q, gain(ctx, share, out));
    band.frequency.setTargetAtTime(ah, at, RISE / 2);
    throat.connect(band);
  }

  const vibrato = [5.1, 4.6].map((hz) => {
    const depth = gain(ctx, 0);
    depth.gain.setTargetAtTime(9, at + 1.5, 2);
    start(hz, "sine", depth);
    return depth;
  });
  for (let voice = 1; voice < CHORDS[0].length; voice++) {
    const side = new StereoPannerNode(ctx, { pan: [0, -0.5, 0.45, -0.2, 0.6][voice] });
    side.connect(gain(ctx, 0.26, throat));
    for (const detune of [-7, 6]) {
      const osc = start(pitch(CHORDS[0][voice]), "sawtooth", side, detune + voice);
      vibrato[voice % 2].connect(osc.detune);
      sing(osc.frequency, voice, at);
    }
  }

  // The floor: felt more than heard, with its octave for small speakers.
  const below = gain(ctx, 0);
  below.connect(mixer.dry);
  below.gain.setValueAtTime(0, at);
  below.gain.setTargetAtTime(1, at, RISE / 3);
  const floor = gain(ctx, 0.042, below);
  sing(start(pitch(CHORDS[0][0]), "sine", floor).frequency, 0, at);
  sing(start(pitch(CHORDS[0][0]) * 2, "triangle", gain(ctx, 0.3, floor)).frequency, 0, at, 2);
  const swell = gain(ctx, 0.017, floor.gain);
  start(0.11, "sine", swell);

  const breath = filter(ctx, "bandpass", 300, 0.7, gain(ctx, 0.11, out));
  breath.frequency.setTargetAtTime(1500, at, RISE / 1.5);
  running.push(loop(ctx, noise.pink, breath));

  return () => {
    const now = ctx.currentTime;
    for (const level of [out, below]) level.gain.setTargetAtTime(0, now, LEAVE);
    for (const source of running) source.stop(now + LEAVE * 8);
  };
}

/** Writes the whole song of one voice at once, so nothing has to run while the dragon is there. */
function sing(frequency: AudioParam, voice: number, at: number, times = 1): void {
  for (let i = 1; i < CHORD_COUNT; i++)
    frequency.setTargetAtTime(pitch(CHORDS[i % CHORDS.length][voice]) * times, at + i * CHORD, 0.14);
}
