import type { Reaction, WorldObject } from "../objects/types";
import type { Frame, WorldContext } from "../scene/feature";

type Making = { wanted: boolean; actions: string[] };

export class Reactions {
  private readonly ready = new Map<string, Reaction>();
  private readonly making = new Map<string, Making>();
  private readonly begun = new Set<string>();
  private readonly world: WorldContext;
  private gone = false;

  constructor(world: WorldContext) {
    this.world = world;
  }

  get idle(): boolean {
    return this.making.size === 0;
  }

  isNew(object: WorldObject): boolean {
    return object.react !== undefined && !this.begun.has(object.id);
  }

  prepare(object: WorldObject): void {
    if (this.ready.has(object.id) || this.making.has(object.id) || !object.react) return;
    const making: Making = { wanted: false, actions: [] };
    this.making.set(object.id, making);
    this.begun.add(object.id);
    Promise.resolve(this.world)
      .then(object.react)
      .then((reaction) => {
        if (this.gone) {
          reaction.dispose?.();
          return;
        }
        this.ready.set(object.id, reaction);
        if (making.wanted) this.guard(object.id, () => reaction.use());
        for (const action of making.actions) this.guard(object.id, () => reaction.act?.(action));
      })
      .catch((error: unknown) => {
        if (!this.gone) console.warn(`[office-next] "${object.id}" cannot react.`, error);
      })
      .finally(() => this.making.delete(object.id));
  }

  use(object: WorldObject): void {
    const reaction = this.ready.get(object.id);
    if (reaction) {
      this.guard(object.id, () => reaction.use());
      return;
    }
    this.prepare(object);
    const making = this.making.get(object.id);
    if (making) making.wanted = true;
  }

  act(id: string, action: string): void {
    const reaction = this.ready.get(id);
    if (reaction) this.guard(id, () => reaction.act?.(action));
    else this.making.get(id)?.actions.push(action);
  }

  held(id: string): ReturnType<NonNullable<Reaction["held"]>> {
    return this.ready.get(id)?.held?.() ?? null;
  }

  close(id: string): void {
    const reaction = this.ready.get(id);
    if (reaction) this.guard(id, () => reaction.close?.());
    const making = this.making.get(id);
    if (!making) return;
    making.wanted = false;
    making.actions.length = 0;
  }

  update(frame: Frame): void {
    for (const [id, reaction] of this.ready) if (reaction.update) this.guard(id, () => reaction.update?.(frame));
  }

  private guard(id: string, run: () => void): void {
    try {
      run();
    } catch (error) {
      console.warn(`[office-next] "${id}" stopped reacting.`, error);
      const reaction = this.ready.get(id);
      this.ready.delete(id);
      try {
        reaction?.dispose?.();
      } catch {}
    }
  }

  dispose(): void {
    this.gone = true;
    for (const [id, reaction] of this.ready) this.guard(id, () => reaction.dispose?.());
    this.ready.clear();
  }
}
