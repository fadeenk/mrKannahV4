import { ORB_COUNT } from "../../hunt/places.ts";
import { Cell } from "../../objects/play/cell.ts";
import { PARTY_AT } from "../../sim/goal.ts";
import type { Signals } from "../../sim/signals.ts";
import type { Giver } from "./list.ts";

/**
 * What the browser keeps, as a key and its value, once the visitor did what opens skins: they are open for good then.
 * The page stores nothing else about it.
 */
const KEPT: Record<Giver, readonly [key: string, value: string]> = {
  dragon: ["office-dragon", "came"],
  goals: ["office-goals", "scored"],
};

function openBefore(by: Giver): boolean {
  const [key, value] = KEPT[by];
  try {
    return window.localStorage.getItem(key) === value;
  } catch {
    return false;
  }
}

/** Whether the visitor may wear the skins that each of them gives. */
export const unlocked: Readonly<Record<Giver, Cell<boolean>>> = {
  dragon: new Cell(openBefore("dragon")),
  goals: new Cell(openBefore("goals")),
};

function unlock(by: Giver): void {
  unlocked[by].write(true);
  try {
    window.localStorage.setItem(...KEPT[by]);
  } catch {
    // Private windows may refuse to store: the skins then stay open for this visit.
  }
}

/** What opens a skin. */
export const OPENS: Readonly<Record<Giver, string>> = {
  dragon: "Summon the dragon",
  goals: `Score ${PARTY_AT} goals`,
};
export const HOW: Readonly<Record<Giver, string>> = {
  dragon: "Find the seven Dragon Balls to summon the dragon.",
  goals: `Score ${PARTY_AT} goals in one visit to unlock it.`,
};
const NEWS: Readonly<Record<Giver, string>> = {
  dragon: "The dragon unlocked its skins for your drone. Pick one on the landing pad.",
  goals: "You unlocked the soccer skin for your drone. Pick it on the landing pad.",
};

/**
 * Opens the skins with the seventh Dragon Ball and with the fifth goal of a visit. It says so when the dragon rises and
 * when the party begins. A party that did not load never begins, so the news does not wait for it.
 */
export function openSkins(signals: Pick<Signals, "on">, say: (words: string) => void): () => void {
  const untold = new Set<Giver>();
  let noParty = false;
  const open = (by: Giver): void => {
    if (unlocked[by].read()) return;
    unlock(by);
    untold.add(by);
  };
  const tell = (by: Giver): void => {
    if (untold.delete(by)) say(NEWS[by]);
  };
  const stops = [
    signals.on("found", ({ total }) => {
      if (total === ORB_COUNT) open("dragon");
    }),
    signals.on("dragon", (here) => {
      if (here) tell("dragon");
    }),
    signals.on("goal", (goals) => {
      if (goals >= PARTY_AT) open("goals");
      if (noParty) tell("goals");
    }),
    signals.on("party", (on) => {
      if (on) tell("goals");
    }),
    signals.on("lost", (feature) => {
      if (feature !== "party") return;
      noParty = true;
      tell("goals");
    }),
  ];
  return () => stops.forEach((stop) => stop());
}
