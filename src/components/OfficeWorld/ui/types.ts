import type { Stick } from "../scene/stick";
import type { Signals } from "../sim/signals.ts";

export type WorldLink = { signals: Signals; stick: Stick };

export type UiProps = {
  link: WorldLink;
  entered: boolean;
  night: boolean;
  calm: boolean;
};
