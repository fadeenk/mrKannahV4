import type { PlaceId } from "../objects/types.ts";
import type { NightHolder } from "./day-night.ts";
import type { BallHit } from "./drone.ts";

export type TinyMoment = "knock" | "comes" | "gift" | "hello" | "leaves";

export type Awaited = {
  place: PlaceId;
  lost: boolean;
};

export type SignalMap = {
  enter: undefined;
  night: boolean;
  lightLost: undefined;
  lost: string;
  reset: undefined;

  goal: number;
  ballHit: BallHit;
  ballKick: undefined;
  ballBounce: number;
  bump: number;
  push: number;

  far: boolean;

  near: string | null;
  used: string;
  panel: string | null;
  flying: string | null;
  arrived: PlaceId;
  awaits: Awaited | null;

  found: { stars: number; total: number };
  dragonCalled: undefined;
  dragon: boolean;
  lamp: boolean;
  tinyDoor: undefined;
  tinyMoment: TinyMoment;
  landed: boolean;
  deck: boolean;

  show: boolean;
  party: boolean;

  askPlace: PlaceId;
  askUse: string | null;
  askAct: string;
  askShow: boolean;
  askClose: undefined;
  askLamp: undefined;
  askSound: boolean;
  holdNight: { by: NightHolder; on: boolean };
  askOtherLight: undefined;
};

type Listener<K extends keyof SignalMap> = (value: SignalMap[K]) => void;

const PATIENT: ReadonlySet<keyof SignalMap> = new Set(["askPlace", "askUse"]);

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

  overhear<K extends keyof SignalMap>(name: K, listener: Listener<K>): () => void {
    const own: Listener<K> = (value) => listener(value);
    this.quiet.add(own as Listener<never>);
    return this.on(name, own);
  }

  on<K extends keyof SignalMap>(name: K, listener: Listener<K>): () => void {
    const set = this.listeners.get(name) ?? new Set<Listener<never>>();
    this.listeners.set(name, set);
    set.add(listener as Listener<never>);
    if (this.waiting?.name === name && !this.quiet.has(listener as Listener<never>)) {
      const value = this.waiting.value as SignalMap[K];
      this.waiting = null;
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
