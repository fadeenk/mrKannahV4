import { useSyncExternalStore } from "react";

/** One value that an object's reaction writes and its panel shows. */
export class Cell<T> {
  private readonly listeners = new Set<() => void>();

  private current: T;

  constructor(first: T) {
    this.current = first;
  }

  readonly read = (): T => this.current;

  write(next: T): void {
    if (Object.is(next, this.current)) return;
    this.current = next;
    for (const tell of this.listeners) tell();
  }

  readonly listen = (tell: () => void): (() => void) => {
    this.listeners.add(tell);
    return () => this.listeners.delete(tell);
  };
}

export function useCell<T>(cell: Cell<T>): T {
  return useSyncExternalStore(cell.listen, cell.read, cell.read);
}
