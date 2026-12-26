import { Cell } from "../objects/play/cell.ts";
import type { PieceName } from "./programme.ts";

/** What the page and the ears know of the fountains. The show in the world writes it, and before it is there its wish. */

/**
 * What a screen reader hears, and why there is no show now: it is on its way (`comes`), it did not load (`lost`), or
 * the dragon is out (`refused`). `flown`: it is over because the visitor flew on.
 */
export type ShowNews = "none" | "comes" | "lost" | "plays" | "calm" | "over" | "flown" | "refused";
export const showNews = new Cell<ShowNews>("none");

/** The view is dark: on the way back, and for less motion on the way there too. */
export const showDark = new Cell(false);

/** Read every frame by the sound: the piece, how far it is, and how much water is in the air, 0 to 1. */
export const fountainsNow: { piece: PieceName; seconds: number; rush: number } = { piece: "rest", seconds: 0, rush: 0 };

/** The visitor left the page. */
export function forgetShow(): void {
  showNews.write("none");
  showDark.write(false);
  Object.assign(fountainsNow, { piece: "rest", seconds: 0, rush: 0 });
}
