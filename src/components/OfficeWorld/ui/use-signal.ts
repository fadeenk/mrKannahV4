import { useEffect, useState } from "react";
import type { SignalMap, Signals } from "../sim/signals.ts";

/** The last value of a signal, as React state. */
export default function useSignal<K extends keyof SignalMap>(
  signals: Signals,
  name: K,
  initial: SignalMap[K],
): SignalMap[K] {
  const [value, setValue] = useState(initial);
  useEffect(() => signals.on(name, (next) => setValue(() => next)), [signals, name]);
  return value;
}
