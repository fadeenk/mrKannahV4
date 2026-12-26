import { MathUtils } from "three";
import type { Frame, MakeFeature, WorldContext } from "../scene/feature";
import { CALL } from "../hunt/call.ts";
import { ORB_COUNT } from "../hunt/places.ts";
import { STREET_Y } from "../outside/layout.ts";
import { BorrowedNight } from "../sim/borrowed-night.ts";
import { Creature } from "./creature";
import { dragonLights } from "./dragon-light";
import { BODY_LENGTH, Spine, SPINE_STEP, Way } from "./flight.ts";

/** Metres of slow circles before it starts to go, and the seconds it takes to go. */
const CIRCLES = 190;
const GOING = 9;
/** Seconds from a call with the ball on the shelf to the dragon. */
const CALLED_AGAIN = 1.5;
/** Seconds that it stays, and its speed, for visitors who asked for less motion. */
const CALM_STAY = 45;
const CALM_SPEED = 0.8;
const CALM_FADE = 5;
/** Light left in the sky for the rest of the night. */
const AFTERGLOW = 0.5;
/** Points of the spine that light the city, and how strongly. */
const LAMPS = [
  [3, 95],
  [15, 120],
  [32, 90],
  [48, 60],
] as const;

type Test = { start: number; rate: number };

/** `?dragon` calls it at Enter without the hunt, `?dragon=24` joins it after 24 seconds, `?dragon=24,0` holds it there. */
function testFromAddress(): Test | null {
  const asked = new URLSearchParams(window.location.search).get("dragon");
  if (asked === null) return null;
  const [start = 0, rate = 1] = asked.split(",").map(Number);
  return { start: start || 0, rate };
}

/** A dragon of light: it rises from the street, flies one long way over the city, and leaves its light in the sky. */
class Dragon {
  private readonly way = new Way();
  private readonly spine = new Spine(this.way);
  private readonly creature: Creature;
  private readonly stop: (() => void)[];
  /** Seconds until it comes; Infinity when nobody called. */
  private wait = Infinity;
  /** The night falls with this much of the wait left; -Infinity once it was asked for. */
  private dusk = -Infinity;
  private readonly night: BorrowedNight;
  private flying = false;
  private seen = false;
  private at = 0;
  private swim = 0;
  /** Seconds in the air, and seconds since it started to go; -1 before that. */
  private age = 0;
  private going = -1;
  private rate = 1;
  private gone = false;
  /** The fountains have the view. The dragon waits for their end. */
  private waits = false;

  constructor(private readonly world: WorldContext) {
    const { scene, signals, levels, audio } = world;
    this.night = new BorrowedNight(signals, levels.night.value > 0.5);
    this.creature = new Creature(this.spine, levels, this.way);
    this.creature.root.visible = false;
    scene.add(this.creature.root);
    this.stop = [
      signals.on("show", (on) => (this.waits = on)),
      signals.on("found", ({ total }) => {
        if (total === ORB_COUNT) this.call(CALL.arrive, CALL.arrive - CALL.answer);
      }),
      // Whoever has seen it once can call it again with the ball on the shelf.
      signals.on("used", (id) => {
        if (id === "dragonball" && this.seen) this.call(CALLED_AGAIN, CALLED_AGAIN);
      }),
    ];
    const test = testFromAddress();
    if (test)
      audio
        .then(() => {
          if (!this.gone) this.rise(test);
        })
        .catch(() => undefined);
  }

  /** One call at a time: a dragon that flies or is on its way does not hear another. */
  private call(wait: number, dusk: number): void {
    if (this.flying || this.wait < Infinity) return;
    this.wait = wait;
    this.dusk = dusk;
    this.world.signals.emit("dragonCalled");
  }

  private rise(test?: Test): void {
    this.wait = Infinity;
    this.flying = true;
    this.at = this.way.street - 6;
    this.swim = this.age = 0;
    this.going = -1;
    this.creature.there.value = 1;
    this.creature.trail.value = 1;
    this.world.signals.emit("dragon", true);
    if (!test) return;
    for (let t = 0; t < test.start && this.flying; t += 1 / 30) this.fly(1 / 30, false);
    this.rate = test.rate;
  }

  update = ({ dt, calm }: Frame): void => {
    if (!this.waits) this.wait -= dt;
    if (this.wait <= this.dusk) {
      this.dusk = -Infinity;
      this.night.take();
    }
    if (this.wait <= 0) this.rise();
    const { creature } = this;
    if (this.flying) this.fly(dt * this.rate, calm);
    else if (this.seen) this.creature.trail.value = MathUtils.damp(this.creature.trail.value, AFTERGLOW, 0.15, dt);
    creature.root.visible = this.flying || this.seen;
    if (!creature.root.visible) return;
    for (const part of creature.root.children) part.visible = this.flying || part === creature.trailMesh;
  };

  private fly(dt: number, calm: boolean): void {
    const { creature, spine, way, world } = this;
    if (calm && this.age === 0) this.at = way.rest;
    this.age += dt;
    this.at += (calm ? CALM_SPEED : way.speedAt(this.at)) * dt;
    this.swim += dt * (calm ? 0.25 : 1);
    spine.update(this.at, this.swim, world.camera.position, dt);

    const leave = calm ? this.age > CALM_STAY : this.at > way.circles + CIRCLES;
    if (leave && this.going < 0) this.going = 0;
    if (this.going >= 0) this.going += dt;
    const span = calm ? CALM_FADE : GOING;
    const come = calm ? MathUtils.smoothstep(this.age, 0, CALM_FADE) : 1;
    const there = come * (1 - MathUtils.smoothstep(this.going, 0, span));
    creature.there.value = there;
    creature.swim.value = this.swim;
    // It breathes with its mouth a little open, and opens it wide as it rises and as it passes the house.
    const near = 1 - MathUtils.smoothstep(spine.head.distanceTo(world.camera.position), 18, 62);
    creature.jaw.value = 0.13 + 0.05 * Math.sin(this.swim * 1.1) + (calm ? 0 : 0.17 * near * (0.6 + 0.4 * Math.sin(this.swim * 0.7)));
    creature.passed.value = calm ? way.rest + this.age * 6 : this.at - BODY_LENGTH * 0.72;

    const night = world.levels.night.value;
    LAMPS.forEach(([point, strength], i) => {
      const p = spine.points[point];
      const here = there * 1.4 > (point * SPINE_STEP) / BODY_LENGTH ? there : 0;
      // Under the street it lights nothing.
      dragonLights[i].set(p.x, p.y, p.z, strength * here * night * MathUtils.smoothstep(p.y, STREET_Y - 2, STREET_Y + 6));
    });

    if (this.going < span) return;
    this.flying = false;
    this.seen = true;
    for (const light of dragonLights) light.w = 0;
    world.signals.emit("dragon", false);
    this.night.giveBack();
  }

  dispose = (): void => {
    this.gone = true;
    for (const end of this.stop) end();
    this.night.dispose();
    for (const light of dragonLights) light.w = 0;
    this.creature.dispose();
  };
}

const make: MakeFeature = (world) => new Dragon(world);

export default make;
