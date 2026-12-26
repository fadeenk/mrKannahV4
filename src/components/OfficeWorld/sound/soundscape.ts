import { MathUtils, Vector3, type Matrix4 } from "three";
import { DOOR } from "../objects/balcony/tiny-door-plan.ts";
import { lakeMiddle, WATER_Y } from "../outside/lake-plan.ts";
import { STREET_Y } from "../outside/layout.ts";
import { GOAL } from "../sim/goal.ts";
import type { Drone } from "../sim/drone.ts";
import type { TinyMoment } from "../sim/signals.ts";
import { accept, cheer, find, notice, turnLight } from "./chimes";
import { startChoir } from "./choir";
import { makeCrowd, playCrowd } from "./crowd";
import { Deck } from "./deck";
import { FountainSound, type Fountains } from "./fountains";
import { bounceBall, bumpDrone, clickLamp, hitBall, kickBall, rustleNet } from "./hits";
import { soon } from "./kit";
import { Mixer, Place } from "./mixer";
import type { Noise } from "./noise";
import { once } from "./once.ts";
import { pushDrone } from "./push";
import { RoomTone } from "./room-tone";
import { Rotors } from "./rotors";
import { enclosed, openAir, toGap } from "./surroundings";
import { tinyVisit } from "./tiny-visit";
import { Weather } from "./weather";

/** Two touches of the same kind closer than this, seconds, are heard as one. */
const APART = { bounce: 0.06, bump: 0.14, net: 0.4 };

/** Seconds between two turns of the dials. They glide, so more turns would cost more and sound the same. */
const TURN = 0.03;

/** What the ears need to know each frame. */
export type Hearing = {
  /** World to camera space. */
  view: Matrix4;
  camera: Vector3;
  drone: Drone;
  ball: Vector3;
  /** 0 to 1 each. */
  night: number;
  rain: number;
  /** The middle of the object in reach. */
  object: Vector3;
  /** The head of the dragon, while it is there. */
  dragon: Vector3;
  fountains: Fountains;
};

const NET = new Vector3(GOAL.x, GOAL.height * 0.6, GOAL.mouthZ / 2);
const LAKE = new Vector3(lakeMiddle().x, WATER_Y + 12, lakeMiddle().z);
/** An eye farther than this from the drone, metres, is on its way without it. */
const APART_FROM_DRONE = 6;
const DOORWAY = new Vector3(DOOR.x, DOOR.sill + DOOR.high / 2, DOOR.lip);

/** Every sound of the office in one context, live or offline. Nothing in here knows the page. */
export class Soundscape {
  readonly mixer: Mixer;
  readonly deck: Deck;
  private readonly rotors: Rotors;
  private readonly weather: Weather;
  private readonly tone: RoomTone;
  private readonly fountains: FountainSound;
  private readonly drone: Place;
  private readonly ball: Place;
  private readonly goal: Place;
  private readonly object: Place;
  private readonly dragon: Place;
  private readonly door: Place;
  private readonly ear = new Vector3();
  private readonly last = { bounce: -1, bump: -1, net: -1 };
  private endChoir: (() => void) | null = null;
  private crowdSound: AudioBuffer | null = null;
  private endCrowd: (() => void) | null = null;
  private turned = -1;

  constructor(
    ctx: BaseAudioContext,
    private readonly noise: Noise,
  ) {
    const mixer = (this.mixer = new Mixer(ctx));
    this.drone = new Place(mixer, { near: 0.38, fall: 0.7, room: 0.22, wide: true });
    this.rotors = new Rotors(ctx, noise, this.drone.input);
    this.weather = new Weather(mixer, noise);
    this.tone = new RoomTone(mixer, noise);
    this.fountains = new FountainSound(mixer, noise);
    this.deck = new Deck(mixer, noise);
    this.ball = new Place(mixer, { near: 0.7, fall: 0.7, room: 0.3 });
    this.goal = new Place(mixer, { near: 1.1, fall: 0.5, room: 0.3 });
    this.object = new Place(mixer, { near: 0.7, fall: 0.5, room: 0.2 });
    this.dragon = new Place(mixer, { near: 40, fall: 0.6 });
    this.door = new Place(mixer, { near: 0.6, fall: 0.8 });
  }

  update({ view, camera, drone, ball, night, rain, object, dragon, fountains }: Hearing): void {
    const now = this.mixer.ctx.currentTime;
    if (now - this.turned < TURN) return;
    this.turned = now;
    // The visitor hears from between the drone and the eye that follows it, or from an eye that left it.
    const left = camera.distanceTo(drone.position) > APART_FROM_DRONE;
    const ear = this.ear.lerpVectors(drone.position, camera, left ? 1 : 0.5);
    const closed = enclosed(drone.position);
    const open = openAir(ear);
    this.rotors.update(drone, drone.velocity.length(), closed, openAir(drone.position), now);
    this.weather.update(rain, 1 - night, open, toGap(ear), MathUtils.clamp(ear.y / STREET_Y, 0, 1), view, now);
    this.tone.update(open, view, now);
    this.fountains.update(fountains, ear.distanceTo(LAKE), open, now);
    this.deck.update(ear, closed, open, view, now);
    this.drone.move(drone.position, view, now);
    this.ball.move(ball, view, now);
    this.ball.below(16_000 - 13_500 * open, now, 1 - 0.5 * open);
    this.goal.move(NET, view, now);
    this.goal.below(16_000 - 12_500 * open, now, 1 - 0.4 * open);
    this.object.move(object, view, now);
    this.dragon.move(dragon, view, now);
    this.dragon.below(3200 + 9000 * open, now);
    this.door.move(DOORWAY, view, now);
    this.door.below(2500 + 13_500 * open, now, 0.4 + 0.6 * open);
  }

  hitBall(speed: number, boosted: boolean): void {
    const at = this.start("bounce");
    if (at !== null) hitBall(this.mixer.ctx, this.noise, this.ball.input, at, speed, boosted);
  }

  kickBall(): void {
    const at = this.start("bounce");
    if (at !== null) kickBall(this.mixer.ctx, this.noise, this.ball.input, at);
  }

  bounceBall(speed: number): void {
    const at = this.start("bounce");
    if (at !== null) bounceBall(this.mixer.ctx, this.noise, this.ball.input, at, speed);
  }

  bumpDrone(speed: number): void {
    const at = this.start("bump");
    if (at !== null) bumpDrone(this.mixer.ctx, this.noise, this.drone.input, at, speed);
  }

  pushDrone(strength: number): void {
    pushDrone(this.mixer.ctx, this.noise, this.drone.input, soon(this.mixer.ctx), strength);
  }

  clickLamp(on: boolean): void {
    clickLamp(this.mixer.ctx, this.noise, this.drone.input, soon(this.mixer.ctx), on);
  }

  thunder(): void {
    this.weather.thunder();
  }

  goalScored(): void {
    const { ctx, hall } = this.mixer;
    const at = soon(ctx);
    rustleNet(ctx, this.noise, this.goal.input, at + 0.03);
    cheer(ctx, this.noise, { to: this.goal.input, hall }, at);
  }

  notice(): void {
    notice(this.mixer.ctx, this.object.input, soon(this.mixer.ctx));
  }

  accept(): void {
    accept(this.mixer.ctx, this.noise, this.object.input, soon(this.mixer.ctx));
  }

  find(total: number): void {
    const { ctx, hall } = this.mixer;
    find(ctx, { to: this.drone.input, hall }, soon(ctx), total);
  }

  turnLight(night: boolean): void {
    const { ctx, hall, dry } = this.mixer;
    turnLight(ctx, this.noise, { to: dry, hall }, soon(ctx), night);
  }

  tinyVisit(moment: TinyMoment): void {
    tinyVisit(this.mixer.ctx, this.noise, this.door.input, soon(this.mixer.ctx), moment);
  }

  setChoir(on: boolean): void {
    if (on === (this.endChoir !== null)) return;
    this.endChoir?.();
    this.endChoir = on ? startChoir(this.mixer, this.noise, this.dragon.input, soon(this.mixer.ctx)) : null;
  }

  /** Draws the crowd ahead of its cheer. */
  readonly prepareCrowd = once(async () => void (this.crowdSound = await makeCrowd(this.noise)));

  /** `age` is how long the party has been on, seconds, or null when nobody cheers. */
  setCrowd(age: number | null): void {
    if (age === null) {
      this.endCrowd?.();
      this.endCrowd = null;
    } else if (!this.endCrowd && this.crowdSound) {
      this.endCrowd = playCrowd(this.mixer, this.crowdSound, soon(this.mixer.ctx), age);
    }
  }

  /** The moment to play a touch, or null when one of its kind has only just sounded. */
  private start(kind: keyof typeof APART): number | null {
    const at = soon(this.mixer.ctx);
    if (at - this.last[kind] < APART[kind]) return null;
    this.last[kind] = at;
    return at;
  }
}
