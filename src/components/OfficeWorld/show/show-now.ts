import { Cell } from "../objects/play/cell.ts";
import type { PieceName } from "./programme.ts";

export type ShowNews = "none" | "comes" | "lost" | "plays" | "calm" | "over" | "flown" | "refused";
export const showNews = new Cell<ShowNews>("none");

export const showDark = new Cell(false);

export const fountainsNow: { piece: PieceName; seconds: number; rush: number } = { piece: "rest", seconds: 0, rush: 0 };

export function forgetShow(): void {
  showNews.write("none");
  showDark.write(false);
  Object.assign(fountainsNow, { piece: "rest", seconds: 0, rush: 0 });
}
