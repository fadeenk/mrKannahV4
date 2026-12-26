import { coatOf, notLoaded, PLAIN, type Coat } from "../objects/back/landing-coat.ts";
import { padAnswer, wornCoat } from "../objects/back/landing-state.ts";
import { tryAgain } from "./downloads.ts";
import type { MakeSkin } from "./skins/body";
import { SKINS, skinOf, type Skin } from "./skins/list.ts";

export type Closet = {
  start: (color: Coat["color"], skin?: { id: string; make: MakeSkin }) => void;
};

export function fetchCoat(leaving: AbortSignal, skins: readonly Skin[] = SKINS): (closet: Closet) => void {
  const coat = coatOf(wornCoat.read(), skins) ?? PLAIN;
  const skin = skinOf(coat.id, skins);
  let make: MakeSkin | null = null;
  let missing: unknown = new Error("it came too late");
  if (skin)
    tryAgain(skin.load, () => leaving.aborted).then(
      (code) => (make = code.default),
      (error: unknown) => (missing = error),
    );
  return (closet) => {
    if (!skin) return closet.start(coat.color);
    try {
      if (!make) throw missing;
      closet.start(coat.color, { id: coat.id, make });
    } catch (error) {
      console.warn(`[office-next] the skin "${coat.id}" did not load.`, error);
      closet.start(PLAIN.color);
      wornCoat.write(PLAIN.id);
      padAnswer.write({ coat: coat.id, words: notLoaded(coat), at: performance.now() });
    }
  };
}
