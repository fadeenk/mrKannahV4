import { lazy } from "react";
import { SHELF_BOOKS, type ShelfBook } from "@site/src/data/bookshelf";
import type { WorldObject } from "../types";

/** Pitch of every view of the shelf, radians: a book is held up the same way from each of them. */
export const SHELF_PITCH = -0.05;
/** A drone that passes this close, metres, can use a book. Pointing at one reaches further (use/choose.ts). */
const BOOK_REACH = 0.42;
/** How far a book comes out of its row while the visitor means it, metres. One on a wire stand rises instead. */
export const PULL = { out: 0.016, up: 0.008 } as const;
/** Air between the box of a book and the board under it, metres. */
const OFF_BOARD = 0.002;

/** A book: the drone hovers in front of its place, level with the shelf's other views so that all are held alike. */
function book(it: ShelfBook): WorldObject {
  const [x, y, z] = it.at;
  const [across, up, deep] = it.half;
  // The box reaches over the way that the book comes out, where only air is.
  const pull = across > deep ? { out: 0, up: PULL.up } : { out: PULL.out, up: 0 };
  return {
    id: `book-${it.id}`,
    name: it.title,
    verb: it.notes ? "Read" : "Take out",
    place: "books",
    part: "back",
    at: [x, y + OFF_BOARD + pull.up / 2, z + pull.out / 2],
    half: [across, up - OFF_BOARD + pull.up / 2, deep + pull.out / 2],
    body: { own: new RegExp(`^DYN_book_${it.id}$`) },
    reach: BOOK_REACH,
    view: { at: [x, Math.max(0.98, y - 0.05), -2.08], yaw: 0, pitch: SHELF_PITCH },
    Panel: lazy(async () => ({ default: (await import("./book-panel")).bookPanel(it) })),
    react: async (world) => (await (await import("./library")).libraryOf(world)).book(it.id),
  };
}

/** The bookshelf: its robot, which has the list, and the twelve books. */
export const SHELF_OBJECTS: readonly WorldObject[] = [
  {
    id: "bookshelf",
    name: "Shelf robot",
    verb: "Ask",
    place: "books",
    part: "back",
    at: [3.755, 0.987, -2.747],
    half: [0.076, 0.096, 0.038],
    body: { own: /^DYN_robot/ },
    view: { at: [3.3, 1.2, -1.72], yaw: 0, pitch: SHELF_PITCH },
    Panel: lazy(() => import("./shelf-panel")),
    react: async (world) => (await (await import("./library")).libraryOf(world)).robot(),
  },
  ...SHELF_BOOKS.map(book),
];
