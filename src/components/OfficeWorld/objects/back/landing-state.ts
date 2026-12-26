import { Cell } from "../play/cell.ts";
import { rememberedCoat, type CoatId } from "./landing-coat.ts";

/** What the page shows of the landing pad. The pad in the world writes it. */

/** The drone's coat. */
export const wornCoat = new Cell<CoatId>(rememberedCoat());

/** Why the drone does not wear the coat that the visitor asked for. The same words at another time are a new answer. */
export const padAnswer = new Cell<{ coat: CoatId; words: string; at: number } | null>(null);

export type PadNews = "away" | "coming" | "landed" | "leaving";
export const padNews = new Cell<PadNews>("away");

/** Whole seconds left of the stronger boost, 0 while there is none. */
export const boostLeft = new Cell(0);

/** For a visitor who asked for less motion: the view is dark while the drone leaves the pad. */
export const padDark = new Cell(false);

/** The visitor left the page. */
export function forgetPad(): void {
  wornCoat.write(rememberedCoat());
  padAnswer.write(null);
  padNews.write("away");
  boostLeft.write(0);
  padDark.write(false);
}
