import type { PlaceId } from "../objects/types.ts";
import type { BallHit } from "./drone.ts";

/** What happens at the tiny door, for the ears and for the hunt. */
export type TinyMoment = "knock" | "comes" | "gift" | "hello" | "leaves";

/** A place that the visitor flies to or stands at while the part of the world that holds it is not there. */
export type Awaited = {
  place: PlaceId;
  /** It did not load: it will not come any more. */
  lost: boolean;
};

/** Everything that the world, its features and the page tell each other. */
export type SignalMap = {
  /** The visitor pressed Enter. */
  enter: undefined;
  /** The light goes to night (true) or day. */
  night: boolean;
  /** The daylight did not load: the light stays at night. */
  dayLost: undefined;
  /** A feature did not load: its name in `FEATURES`. */
  lost: string;
  /** Back to the start (R). */
  reset: undefined;

  /** Goals so far. */
  goal: number;
  /** The drone flew into the ball. */
  ballHit: BallHit;
  /** A click or tap kicked the ball. */
  ballKick: undefined;
  /** The ball met a surface, m/s. */
  ballBounce: number;
  /** The drone met a surface, m/s. */
  bump: number;
  /** The drone got its push over the balcony's rail: how strong, 0 to 1. */
  push: number;

  /** The drone is far out over the quarter (true) or near the house again. */
  far: boolean;

  /** The object in reach changed: its id, or null. */
  near: string | null;
  /** The visitor used an object: its id. */
  used: string;
  /** An object's panel opened (its id) or closed (null). */
  panel: string | null;
  /** The autopilot started toward a place or an object, or let go of the drone (null). */
  flying: string | null;
  /** The autopilot reached a place. */
  arrived: PlaceId;
  /** The visitor is at a place that has not loaded yet, or on the way to it; null when there is none. */
  awaits: Awaited | null;

  /** A Dragon Ball was found: its stars, and how many are found now. */
  found: { stars: number; total: number };
  /** Somebody called the dragon of light: it comes in some seconds. */
  dragonCalled: undefined;
  /** The dragon of light rises (true) or is gone (false). */
  dragon: boolean;
  /** The drone's headlight went on (true) or off. */
  lamp: boolean;
  /** The tiny door on the balcony stands open after a knock. */
  tinyDoor: undefined;
  /** One moment of the visit at the tiny door. */
  tinyMoment: TinyMoment;
  /** The drone stands on its pad with still rotors (true) or takes off again. */
  landed: boolean;
  /** The deck on the shelf plays (true) or stops. */
  deck: boolean;

  /** The fountain show has the view (true) or gave it back. */
  show: boolean;
  /** The party for the goal number `PARTY_AT` is on (true) or over. */
  party: boolean;

  /** Request: fly to a place. */
  askPlace: PlaceId;
  /** Request: use an object by id, from anywhere; null uses the one in reach (E). */
  askUse: string | null;
  /** Request: the open panel asks its object to do something, such as "roll". */
  askAct: string;
  /** Request: start the fountain show (true) or end it. An early one waits in show/show-wish.ts. */
  askShow: boolean;
  /** Request: close the open panel. */
  askClose: undefined;
  /** Request: switch the headlight (F). */
  askLamp: undefined;
  /** Request: sound on (true) or off. */
  askSound: boolean;
  /** Request: night (true) or day. A day that is still loading comes as soon as it is here. */
  askNight: boolean;
  /** Request of the visitor: the other light (N). */
  askOtherLight: undefined;
};

type Listener<K extends keyof SignalMap> = (value: SignalMap[K]) => void;

/** Requests that the visitor can make before the feature that answers them has loaded. The last one waits for it. */
const PATIENT: ReadonlySet<keyof SignalMap> = new Set(["askPlace", "askUse"]);

/** A listener that throws is its own problem: neither the sender nor the other listeners stop for it. */
function hear(name: string, run: () => void): void {
  try {
    run();
  } catch (error) {
    console.warn(`[office-next] a listener of "${name}" failed.`, error);
  }
}

export class Signals {
  private readonly listeners = new Map<keyof SignalMap, Set<Listener<never>>>();
  private readonly quiet = new Set<Listener<never>>();
  private waiting: { name: keyof SignalMap; value: unknown } | null = null;

  /** Hears a request that another listener answers: the request still waits for that one. */
  overhear<K extends keyof SignalMap>(name: K, listener: Listener<K>): () => void {
    const own: Listener<K> = (value) => listener(value);
    this.quiet.add(own as Listener<never>);
    return this.on(name, own);
  }

  /** Returns the function that stops listening. */
  on<K extends keyof SignalMap>(name: K, listener: Listener<K>): () => void {
    const set = this.listeners.get(name) ?? new Set<Listener<never>>();
    this.listeners.set(name, set);
    set.add(listener as Listener<never>);
    if (this.waiting?.name === name && !this.quiet.has(listener as Listener<never>)) {
      const value = this.waiting.value as SignalMap[K];
      this.waiting = null;
      // Later, so that the listener's owner is complete.
      queueMicrotask(() => {
        if (set.has(listener as Listener<never>)) hear(name, () => listener(value));
      });
    }
    return () => set.delete(listener as Listener<never>);
  }

  emit<K extends keyof SignalMap>(...[name, value]: SignalMap[K] extends undefined ? [K] : [K, SignalMap[K]]): void {
    const listeners = [...(this.listeners.get(name) ?? [])];
    if (PATIENT.has(name) && listeners.every((l) => this.quiet.has(l))) this.waiting = { name, value };
    for (const listener of listeners) hear(name, () => (listener as Listener<K>)(value as SignalMap[K]));
  }
}
