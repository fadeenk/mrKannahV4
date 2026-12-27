import { useSyncExternalStore } from "react";
import { modeAt } from "@site/src/data/daylight";
import type { OfficeMode } from "@site/src/data/office-scene";

const LOOK_MS = 15_000;

const watchers = new Set<() => void>();
let seen: OfficeMode | null = null;
let timer = 0;

export function clockLight(): OfficeMode {
  if (watchers.size === 0) return modeAt(new Date());
  return (seen ??= modeAt(new Date()));
}

function look(): void {
  const now = modeAt(new Date());
  if (now === seen) return;
  seen = now;
  for (const watcher of watchers) watcher();
}

function watch(watcher: () => void): () => void {
  if (watchers.size === 0) timer = window.setInterval(look, LOOK_MS);
  watchers.add(watcher);
  return () => {
    watchers.delete(watcher);
    if (watchers.size > 0) return;
    window.clearInterval(timer);
    seen = null;
  };
}

export default function useClockLight(): OfficeMode {
  return useSyncExternalStore(watch, clockLight);
}
