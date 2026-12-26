import { Cell } from "../play/cell.ts";
import { rememberedCoat, type CoatId } from "./landing-coat.ts";

export const wornCoat = new Cell<CoatId>(rememberedCoat());

export const padAnswer = new Cell<{ coat: CoatId; words: string; at: number } | null>(null);

export type PadNews = "away" | "coming" | "landed" | "leaving";
export const padNews = new Cell<PadNews>("away");

export const boostLeft = new Cell(0);

export const padDark = new Cell(false);

export function forgetPad(): void {
  wornCoat.write(rememberedCoat());
  padAnswer.write(null);
  padNews.write("away");
  boostLeft.write(0);
  padDark.write(false);
}
