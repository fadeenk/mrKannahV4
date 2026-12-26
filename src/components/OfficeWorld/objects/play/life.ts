import { disposeAll } from "../../scene/dispose-all.ts";
import type { Frame, MakeFeature, WorldContext } from "../../scene/feature";
import { kickFrom, kickView } from "../../sim/shot.ts";
import type { Reaction } from "../types";
import { BALL, FRAME_IDS, GAME_IDS } from "./places";
import { Bonsai } from "./bonsai";
import { Calendar } from "./calendar";
import { WallClock } from "./clock";
import { Deck } from "./deck";
import { DragonBall } from "./dragon-ball";
import { WallFrame } from "./frames";
import { Games } from "./games";
import type { Thing } from "./nodes";
import { Pi } from "./pi";

function asksForCalm(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The box that glows stands this far over the floor, metres, so that the floor stays dark. */
const OVER_FLOOR = 0.004;

/** The soccer ball for visitors on the keyboard: using it kicks it away from the drone. */
class KickedBall implements Thing {
  private calm = asksForCalm();

  constructor(private readonly world: WorldContext) {
    BALL.view = () => kickView(world.ball, this.calm, world.solids);
  }

  use(): void {
    const { ball, drone, signals, solids } = this.world;
    kickFrom(ball, drone.position, this.calm, solids);
    signals.emit("ballKick");
  }

  update({ calm }: Frame): void {
    this.calm = calm;
    this.world.ball.position.toArray(BALL.at);
    BALL.at[1] += OVER_FLOOR;
  }

  dispose(): void {
    BALL.view = null;
  }
}

/** Everything on the shelf and the picture wall that lives on its own: it turns, blinks and tells the time. */
class PlayLife {
  private readonly things = new Map<string, Thing>();
  private readonly uses = new Map<string, () => void>();
  private seen = -1;
  private ended = false;

  constructor(world: WorldContext) {
    this.add("deck", () => new Deck(world));
    this.add("pi", () => new Pi(world));
    this.add("dragonball", () => new DragonBall(world));
    this.add("bonsai", () => new Bonsai(world));
    this.add("wall_calendar", () => new Calendar(world));
    this.add("wall_clock", () => new WallClock(world));
    this.add("ball", () => new KickedBall(world));
    for (const id of FRAME_IDS) this.add(id, () => new WallFrame(world, id));
    this.add("games", () => {
      const games = new Games(world, asksForCalm());
      for (const id of GAME_IDS) this.uses.set(id, () => games.useBox(id));
      return games;
    });
  }

  /** One that fails leaves the others alone. */
  private add(id: string, make: () => Thing): void {
    try {
      this.things.set(id, make());
    } catch (error) {
      console.warn(`[office-next] "${id}" stays still.`, error);
    }
  }

  /** The feature and every reaction call this in the same frame; only the first call counts. */
  update(frame: Frame): void {
    if (frame.time === this.seen || this.ended) return;
    this.seen = frame.time;
    for (const [id, thing] of this.things) {
      try {
        thing.update(frame);
      } catch (error) {
        console.warn(`[office-next] "${id}" stands still from now on.`, error);
        this.things.delete(id);
      }
    }
  }

  reaction(id: string): Reaction {
    const thing = this.things.get(this.uses.has(id) ? "games" : id);
    return {
      use: () => (this.uses.get(id) ?? (() => thing?.use?.()))(),
      act: (action) => thing?.act?.(action),
      close: () => thing?.close?.(),
      update: (frame) => this.update(frame),
    };
  }

  dispose(): void {
    if (this.ended) return;
    this.ended = true;
    disposeAll(this.things.values());
  }
}

const lives = new WeakMap<WorldContext, PlayLife>();

function lifeOf(world: WorldContext): PlayLife {
  const known = lives.get(world);
  if (known) return known;
  const life = new PlayLife(world);
  lives.set(world, life);
  return life;
}

export async function reactionOf(world: WorldContext, id: string): Promise<Reaction> {
  await world.whole;
  return lifeOf(world).reaction(id);
}

/** The feature: starts the life of these objects with the world, not only when one is first used. */
const make: MakeFeature = async (world) => {
  await world.whole;
  const life = lifeOf(world);
  return { update: (frame) => life.update(frame), dispose: () => life.dispose() };
};

export default make;
