import { Cell } from "../play/cell";

export type BadgeSide = "hangs" | "front" | "code";

export const badgeSide = new Cell<BadgeSide>("hangs");

export const BADGE_STEP: Readonly<Record<BadgeSide, string>> = {
  hangs: "Pick up",
  front: "Show QR code",
  code: "Back to contact details",
};
