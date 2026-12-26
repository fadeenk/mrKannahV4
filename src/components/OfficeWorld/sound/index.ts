import { Vector3 } from "three";
import { dragonLights } from "../dragon/dragon-light";
import { filmPlays } from "../objects/desk/film-plays";
import { deckPlays } from "../objects/play/deck-plays";
import { weatherOf } from "../outside/weather";
import type { Feature, Frame, MakeFeature, WorldContext } from "../scene/feature";
import { fountainsNow } from "../show/show-now";
import { soundWanted } from "./choice";
import { makeNoise, type Noise } from "./noise";
import { Soundscape, type Hearing } from "./soundscape";
import { tune } from "./tune.ts";

/** Time constants of the volume, seconds: the first sound after Enter, a return, and a mute. */
const ENTER = 0.7;
const RETURN = 0.12;
const LEAVE = 0.035;
/** Lightning brighter than this is answered, at most this often, seconds. */
const FLASH = 0.3;
const FLASH_APART = 8;
/** The mute has died away after this, and the context may sleep. */
const LEAVE_MS = 330;
/** An audio clock that stands still this long, seconds, has lost its speakers. */
const STALL = 0.4;
/** Objects whose panel starts a film with a sound of its own. The display's film starts later, at a press in its panel. */
const FILMS: ReadonlySet<string> = new Set(["pi", "arkus_video"]);

/** The sounds in the live context, and when that context runs. */
class Player {
  readonly sounds: Soundscape;
  /** Null until the first word about it, so that a visit that starts muted goes to sleep as well. */
  private on: boolean | null = null;
  private sleep = 0;
  private entered = false;
  private clock = -1;
  private movedAt = 0;
  private stalled = false;

  constructor(
    private readonly ctx: AudioContext,
    noise: Noise,
  ) {
    this.sounds = new Soundscape(ctx, noise);
  }

  /** False while muted, hidden or stalled: a clock at rest would keep every event and play them all at once later. */
  get awake(): boolean {
    return this.on === true && this.ctx.state === "running" && !this.stalled;
  }

  /** The context rests, after a mute or in a hidden tab. */
  get asleep(): boolean {
    return this.ctx.state !== "running";
  }

  /** A context whose output device hangs still says that it runs. Only its clock tells. `time` is the world's, seconds. */
  watch(time: number): void {
    const { currentTime } = this.ctx;
    if (currentTime !== this.clock) {
      this.clock = currentTime;
      this.movedAt = time;
    }
    this.stalled = time - this.movedAt > STALL;
  }

  set(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    window.clearTimeout(this.sleep);
    const { gain } = this.sounds.mixer.volume;
    gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, on ? (this.entered ? RETURN : ENTER) : LEAVE);
    if (on) {
      this.entered = true;
      this.wake();
    } else {
      this.sleep = window.setTimeout(() => void this.ctx.suspend().catch(() => undefined), LEAVE_MS);
    }
  }

  /** iOS stops a context by itself, after a call for example. It starts again only on a touch or a key. */
  readonly wake = (): void => {
    if (this.on && this.ctx.state !== "running" && this.ctx.state !== "closed") this.ctx.resume().catch(() => undefined);
  };

  dispose(): void {
    this.set(false);
    window.clearTimeout(this.sleep);
    window.setTimeout(() => void this.ctx.close().catch(() => undefined), LEAVE_MS);
  }
}

const make: MakeFeature = (world: WorldContext): Feature => {
  const { signals, drone, ball, camera, levels } = world;
  const stop = new AbortController();
  let player: Player | null = null;
  /** The film of a panel, and the show of the fountains, have the ear for themselves. */
  let film = false;
  let show = false;
  let dragon = false;
  /** Seconds that the party has been on, or null. */
  let party: number | null = null;
  let flashed = -FLASH_APART;
  const { rain, flash } = weatherOf(levels);

  const hearing: Hearing = {
    view: camera.matrixWorldInverse,
    camera: camera.position,
    drone,
    ball: ball.position,
    object: levels.focusAt.value,
    dragon: new Vector3(),
    fountains: fountainsNow,
    night: levels.night.value,
    rain: levels.night.value * rain.value,
  };

  const listen = (): void => {
    player?.set(soundWanted() && !document.hidden);
    // It must not go on from here when the sound is back later: `update` starts it at the place where the party is.
    if (!player?.awake) player?.sounds.setCrowd(null);
  };
  const warn = (error: unknown): void => console.warn("[office-next] the deck could not play.", error);
  const setDeck = (on: boolean): void => {
    if (on) player?.sounds.deck.play().catch(warn);
    else player?.sounds.deck.stop(player.asleep);
  };
  const hush = (): void => player?.sounds.deck.hush(film || show || filmPlays.read());
  const setFilm = (on: boolean): void => {
    if (on === film) return;
    film = on;
    hush();
  };
  const setShow = (on: boolean): void => {
    show = on;
    hush();
  };
  const setDragon = (on: boolean): void => {
    dragon = on;
    player?.sounds.setChoir(on);
  };
  const setParty = (on: boolean): void => {
    party = on ? 0 : null;
    if (!on) player?.sounds.setCrowd(null);
  };
  /** The first goal says that this visitor may see the party. */
  const expectCrowd = (): void => {
    player?.sounds.prepareCrowd().catch((error: unknown) => console.warn("[office-next] the crowd stays silent.", error));
  };
  /** Plays a moment, if anyone can hear it now. */
  const play = (moment: (sounds: Soundscape) => void): void => {
    if (player?.awake) moment(player.sounds);
  };

  const start = async (): Promise<void> => {
    const noise = await makeNoise();
    const ctx = await world.audio;
    if (stop.signal.aborted) {
      await ctx.close();
      return;
    }
    player = new Player(ctx, noise);
    player.sounds.update(hearing);
    listen();
    // The visitor may have used the deck before its sound was there.
    setDeck(deckPlays.read());
    hush();
    setDragon(dragon);
    document.addEventListener("visibilitychange", listen, { signal: stop.signal });
    for (const press of ["pointerdown", "keydown"])
      window.addEventListener(press, player.wake, { signal: stop.signal, capture: true });
    await player.sounds.mixer.openHall();
  };
  start().catch((error: unknown) => console.warn("[office-next] the sound could not start.", error));

  const off = [
    signals.on("askSound", listen),
    signals.on("ballHit", ({ speed, boosted }) => play((s) => s.hitBall(speed, boosted))),
    signals.on("ballKick", () => play((s) => s.kickBall())),
    signals.on("ballBounce", (speed) => play((s) => s.bounceBall(speed))),
    signals.on("bump", (speed) => play((s) => s.bumpDrone(speed))),
    signals.on("push", (strength) => play((s) => s.pushDrone(strength))),
    signals.on("lamp", (on) => play((s) => s.clickLamp(on))),
    signals.on("goal", () => {
      play((s) => s.goalScored());
      expectCrowd();
    }),
    signals.on("party", setParty),
    signals.on("near", (id) => id && play((s) => s.notice())),
    signals.on("used", () => play((s) => s.accept())),
    signals.on("found", ({ total }) => play((s) => s.find(total))),
    signals.on("night", (night) => play((s) => s.turnLight(night))),
    signals.on("deck", setDeck),
    signals.on("panel", (id) => setFilm(id !== null && FILMS.has(id))),
    filmPlays.listen(hush),
    signals.on("dragon", setDragon),
    signals.on("show", setShow),
    signals.on("tinyMoment", (moment) => play((s) => s.tinyVisit(moment))),
  ];

  tune.beat = () => (player?.awake ? player.sounds.deck.beat() : null);

  return {
    update: ({ night, time, dt }: Frame) => {
      if (party !== null) party += dt;
      player?.watch(time);
      if (!player?.awake) return;
      hearing.night = night;
      hearing.rain = night * rain.value;
      const [{ x, y, z }] = dragonLights;
      hearing.dragon.set(x, y, z);
      player.sounds.update(hearing);
      if (party !== null) player.sounds.setCrowd(party);
      if (flash.value > FLASH && time - flashed > FLASH_APART) {
        flashed = time;
        player.sounds.thunder();
      }
    },
    dispose: () => {
      stop.abort();
      tune.beat = () => null;
      for (const end of off) end();
      player?.dispose();
      player = null;
    },
  };
};

export default make;
