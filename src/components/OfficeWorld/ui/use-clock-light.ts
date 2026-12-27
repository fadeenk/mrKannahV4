import { useEffect, useState } from "react";
import { modeAt } from "@site/src/data/daylight";
import type { OfficeMode } from "@site/src/data/office-scene";

const LOOK_MS = 15_000;

export default function useClockLight(): OfficeMode {
  const [mode, setMode] = useState<OfficeMode>(() => modeAt(new Date()));
  useEffect(() => {
    const id = window.setInterval(() => setMode(modeAt(new Date())), LOOK_MS);
    return () => window.clearInterval(id);
  }, []);
  return mode;
}
