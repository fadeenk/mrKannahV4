import { Vector3 } from "three";
import type { WorldPart } from "../../../data/office-world.ts";
import type { Place } from "../objects/places.ts";
import { viewDirection, type Drone } from "../sim/drone.ts";
import type { Awaited, Signals } from "../sim/signals.ts";

/** A drone that is so near to a place, metres, is there. */
const THERE = 1.2;
/** What a place shows stands so far before its drone, metres. */
const AHEAD = 1;
/** The drone looks at it from this far, metres, and within this cosine. */
const SEES = 2.7;
const LOOKS = 0.8;
/** The word stays a little longer than it needs to come. */
const HOLD = 1.15;

const toward = new Vector3();
const view = new Vector3();

type Later = { place: Place; part: WorldPart; at: Vector3; shows: Vector3 };

/** Knows which parts of the world are still on their way, and says so when the visitor flies to the place of one. */
export class Arrivals {
  private readonly places: readonly Later[];
  private readonly here = new Set<WorldPart>();
  private readonly gone = new Set<WorldPart>();
  /** The place whose button the visitor pressed last, until the drone is there or the visitor flies elsewhere. */
  private asked: string | null = null;
  private now: Awaited | null = null;
  private readonly signals: Signals;
  private readonly stops: (() => void)[];

  constructor(places: readonly Place[], signals: Signals) {
    this.signals = signals;
    this.places = places.flatMap((place) => {
      if (!place.comes) return [];
      const at = new Vector3(...place.view.at);
      const shows = viewDirection(place.view, new Vector3()).multiplyScalar(AHEAD).add(at);
      return [{ place, part: place.comes.part, at, shows }];
    });
    this.stops = [
      signals.overhear("askPlace", (id) => (this.asked = id)),
      signals.on("flying", (id) => {
        if (id !== this.asked) this.asked = null;
      }),
    ];
  }

  /** The part that the visitor waits for. */
  get wanted(): WorldPart | null {
    if (!this.now || this.now.lost) return null;
    const { place } = this.now;
    return this.places.find((l) => l.place.id === place)?.part ?? null;
  }

  shows(part: WorldPart): void {
    this.here.add(part);
  }

  fails(part: WorldPart): void {
    this.gone.add(part);
  }

  update(drone: Pick<Drone, "position" | "yaw" | "pitch">): void {
    if (!this.now && this.places.every(({ part }) => this.here.has(part))) return;
    const next = this.find(drone);
    const lost = next !== null && this.gone.has(next.part);
    if (next?.place.id === this.now?.place && lost === (this.now?.lost ?? false)) return;
    this.now = next && { place: next.place.id, lost };
    this.signals.emit("awaits", this.now);
  }

  private find(drone: Pick<Drone, "position" | "yaw" | "pitch">): Later | null {
    const missing = this.places.filter(({ part }) => !this.here.has(part));
    const asked = missing.find(({ place }) => place.id === this.asked);
    if (asked) return asked;
    viewDirection(drone, view);
    let best: Later | null = null;
    let most = 0;
    for (const later of missing) {
      const slack = later.place.id === this.now?.place ? HOLD : 1;
      const away = toward.subVectors(later.shows, drone.position).length();
      const looks = away < 0.01 ? 1 : toward.dot(view) / away;
      const seen = away < SEES * slack && looks > LOOKS / slack;
      if (!seen && drone.position.distanceTo(later.at) > THERE * slack) continue;
      const score = (2 + looks) * slack;
      if (score > most) [best, most] = [later, score];
    }
    return best;
  }

  dispose(): void {
    for (const stop of this.stops) stop();
  }
}
