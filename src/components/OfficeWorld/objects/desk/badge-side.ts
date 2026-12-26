import { Cell } from "../play/cell";

export type BadgeSide = "hangs" | "front" | "code";

/** What the badge shows: it hangs on its hook, or it is held up with one of its sides. Its reaction writes it. */
export const badgeSide = new Cell<BadgeSide>("hangs");

/** What the next step does with the badge, for each side. */
export const BADGE_STEP: Readonly<Record<BadgeSide, string>> = {
  hangs: "Pick up",
  front: "Show QR code",
  code: "Back to contact details",
};
