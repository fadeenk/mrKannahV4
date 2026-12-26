import type { Matrix4, Vector3 } from "three";
import { Dial, filter, gain, pause } from "./kit";
import { random } from "./noise";

const CEILING = 0.87;
const STRAIGHT = 0.6;

function safety(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(4097);
  const over = CEILING - STRAIGHT;
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    const past = Math.abs(x) - STRAIGHT;
    curve[i] = past <= 0 ? x : Math.sign(x) * (STRAIGHT + over * Math.tanh(past / over));
  }
  return curve;
}

function answer(ctx: BaseAudioContext, seconds: number, fall: number, dark: number, seed: number): AudioBuffer {
  const length = Math.round(seconds * ctx.sampleRate);
  const buffer = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: ctx.sampleRate });
  for (let channel = 0; channel < 2; channel++) {
    const rnd = random(seed + channel);
    const data = new Float32Array(length);
    const fade = Math.exp(-1 / (fall * ctx.sampleRate));
    const dim = Math.exp(-1 / (fall * 0.6 * ctx.sampleRate));
    let level = 1;
    let bright = 1 - dark;
    let v = 0;
    for (let i = 0; i < length; i++) {
      v += (rnd() * 2 - 1 - v) * (dark + bright);
      data[i] = v * level;
      level *= fade;
      bright *= dim;
    }
    for (let i = 0; i < 100; i++) data[i] *= i / 100;
    for (let i = 0; i < 400; i++) data[length - 1 - i] *= i / 400;
    buffer.copyToChannel(data, channel);
  }
  return buffer;
}

export class Mixer {
  readonly dry: GainNode;
  readonly room: GainNode;
  readonly hall: GainNode;
  readonly volume: GainNode;
  private readonly floor: AudioNode;

  constructor(readonly ctx: BaseAudioContext) {
    this.volume = gain(ctx, 0, ctx.destination);
    const last = new WaveShaperNode(ctx, { curve: safety() });
    last.connect(this.volume);
    const squeeze = new DynamicsCompressorNode(ctx, { threshold: -12, knee: 12, ratio: 4, attack: 0.004, release: 0.2 });
    squeeze.connect(gain(ctx, 0.75, last));
    const floor = filter(ctx, "highpass", 32, 0.6, squeeze);
    this.dry = gain(ctx, 1, floor);
    this.room = gain(ctx, 1);
    this.hall = gain(ctx, 1);
    this.floor = floor;
    this.build(this.room, 0.9, answer(ctx, 0.5, 0.075, 0.12, 41));
  }

  async openHall(): Promise<void> {
    await pause();
    const buffer = answer(this.ctx, 2.4, 0.5, 0.1, 43);
    await pause();
    if (this.ctx.state !== "closed") this.build(this.hall, 1.1, buffer);
  }

  private build(from: GainNode, level: number, buffer: AudioBuffer): void {
    const ring = new ConvolverNode(this.ctx, { buffer });
    from.connect(ring);
    ring.connect(gain(this.ctx, level, this.floor));
  }
}

export type PlaceShape = {
  near: number;
  fall: number;
  room?: number;
  wide?: boolean;
};

const at = { x: 0, y: 0, z: 0 };

export class Place {
  readonly input: GainNode;
  private readonly wall: BiquadFilterNode;
  private readonly muffle: Dial;
  private readonly level: Dial;
  private readonly x: Dial;
  private readonly y: Dial;
  private readonly z: Dial;

  constructor(mixer: Mixer, { near, fall, room = 0, wide = false }: PlaceShape) {
    const { ctx } = mixer;
    const panner = new PannerNode(ctx, {
      panningModel: "equalpower",
      distanceModel: "inverse",
      refDistance: near,
      rolloffFactor: fall,
      ...(wide ? {} : { channelCount: 1, channelCountMode: "explicit" }),
    });
    panner.connect(mixer.dry);
    this.wall = filter(ctx, "lowpass", 18_000, 0.5, panner);
    this.input = gain(ctx, 1, this.wall);
    if (room > 0) this.wall.connect(gain(ctx, room, mixer.room));
    this.muffle = new Dial(this.wall.frequency, 0.08, true);
    this.level = new Dial(this.input.gain, 0.1);
    this.x = new Dial(panner.positionX, 0.03, true);
    this.y = new Dial(panner.positionY, 0.03, true);
    this.z = new Dial(panner.positionZ, 0.03, true);
  }

  move(world: Vector3, view: Matrix4, now: number): void {
    const e = view.elements;
    const { x, y, z } = world;
    at.x = e[0] * x + e[4] * y + e[8] * z + e[12];
    at.y = e[1] * x + e[5] * y + e[9] * z + e[13];
    at.z = e[2] * x + e[6] * y + e[10] * z + e[14];
    this.x.set(at.x, now);
    this.y.set(at.y, now);
    this.z.set(at.z, now);
  }

  below(hz: number, now: number, share = 1): void {
    this.muffle.set(hz, now);
    this.level.set(share, now);
  }
}
