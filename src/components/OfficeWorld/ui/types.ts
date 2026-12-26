import type { Stick } from "../scene/stick";
import type { Signals } from "../sim/signals.ts";

/** The line between the page and the world. It exists before the world has loaded. */
export type WorldLink = { signals: Signals; stick: Stick };

export type UiProps = {
  link: WorldLink;
  /** The visitor pressed Enter. */
  entered: boolean;
  night: boolean;
  calm: boolean;
};
