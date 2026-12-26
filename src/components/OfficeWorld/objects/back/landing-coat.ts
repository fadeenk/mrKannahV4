import { SKINS, skinOf, type Giver, type Skin, type SkinId } from "../../scene/skins/list.ts";
import { HOW, unlocked } from "../../scene/skins/unlock.ts";
import { PAINTS, paintOf, type PaintId } from "./landing-paint.ts";

/** What the drone can wear: a plain colour, or a skin that the visitor has to open. */
export type CoatId = PaintId | SkinId;

export type Coat = {
  id: CoatId;
  name: string;
  color: readonly [number, number, number];
  /** What opens it, or null for a plain colour. */
  by: Giver | null;
};

/** What the drone wears until the visitor chooses. */
export const PLAIN: Coat = { ...PAINTS[0], by: null };

export function coatOf(id: string, skins: readonly Skin[] = SKINS): Coat | undefined {
  const skin = skinOf(id, skins);
  const found = skin ?? paintOf(id);
  return found && { id: found.id as CoatId, name: found.name, color: found.color, by: skin?.by ?? null };
}

/** Why the visitor cannot put this coat on, or null when nothing is in the way. */
export function refusal({ name, by }: Coat): string | null {
  return by === null || unlocked[by].read() ? null : `${name} is locked. ${HOW[by]}`;
}

/** What the pad says about a skin whose file did not come. */
export const notLoaded = ({ name }: Coat): string => `${name} did not load. Check your connection, then pick it again.`;

/** The coat that the visitor chose last. It outlives the visit. */
const KEY = "office-coat";

/** What the drone wears at the start of a visit: the last choice, where this browser kept one that the visitor may wear. */
export function rememberedCoat(): CoatId {
  try {
    const coat = coatOf(window.localStorage.getItem(KEY) ?? PLAIN.id);
    if (coat && refusal(coat) === null) return coat.id;
  } catch {
    // Private windows may hide the storage.
  }
  return PLAIN.id;
}

export function rememberCoat(id: CoatId): void {
  try {
    const { localStorage } = window;
    // First away with the old one, or a full storage would bring it back at the next visit.
    localStorage.removeItem(KEY);
    localStorage.setItem(KEY, id);
  } catch {
    // The choice then lasts for this visit.
  }
}
