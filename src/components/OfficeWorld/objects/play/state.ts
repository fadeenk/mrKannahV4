import { HAUNTS, type Haunt } from "@site/src/components/OfficeScene/diegetic/playground-die";
import { Cell } from "./cell";

/** What the panels of the deck and the games show. The reactions in the world write it. */

export type HauntRoll = {
  haunt: Haunt;
  /** The face that landed on top, or null while the die tumbles. */
  value: number | null;
};

export const hauntRoll = new Cell<HauntRoll | null>(null);

let last: Haunt | null = null;

/** A haunt at random, never the same one twice in a row. */
export function drawHaunt(): Haunt {
  const others = HAUNTS.filter((h) => h !== last);
  last = others[Math.floor(Math.random() * others.length)];
  return last;
}
