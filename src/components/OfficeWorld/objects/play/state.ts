import { HAUNTS, type Haunt } from "@site/src/components/OfficeScene/diegetic/playground-die";
import { Cell } from "./cell";

export type HauntRoll = {
  haunt: Haunt;
  value: number | null;
};

export const hauntRoll = new Cell<HauntRoll | null>(null);

let last: Haunt | null = null;

export function drawHaunt(): Haunt {
  const others = HAUNTS.filter((h) => h !== last);
  last = others[Math.floor(Math.random() * others.length)];
  return last;
}
