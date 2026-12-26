import { SKINS, skinOf, type Giver, type Skin, type SkinId } from "../../scene/skins/list.ts";
import { HOW, unlocked } from "../../scene/skins/unlock.ts";
import { PAINTS, paintOf, type PaintId } from "./landing-paint.ts";

export type CoatId = PaintId | SkinId;

export type Coat = {
  id: CoatId;
  name: string;
  color: readonly [number, number, number];
  by: Giver | null;
};

export const PLAIN: Coat = { ...PAINTS[0], by: null };

export function coatOf(id: string, skins: readonly Skin[] = SKINS): Coat | undefined {
  const skin = skinOf(id, skins);
  const found = skin ?? paintOf(id);
  return found && { id: found.id as CoatId, name: found.name, color: found.color, by: skin?.by ?? null };
}

export function refusal({ name, by }: Coat): string | null {
  return by === null || unlocked[by].read() ? null : `${name} is locked. ${HOW[by]}`;
}

export const notLoaded = ({ name }: Coat): string => `${name} did not load. Check your connection, then pick it again.`;

const KEY = "office-coat";

export function rememberedCoat(): CoatId {
  try {
    const coat = coatOf(window.localStorage.getItem(KEY) ?? PLAIN.id);
    if (coat && refusal(coat) === null) return coat.id;
  } catch {}
  return PLAIN.id;
}

export function rememberCoat(id: CoatId): void {
  try {
    const { localStorage } = window;
    localStorage.removeItem(KEY);
    localStorage.setItem(KEY, id);
  } catch {}
}
