import type { OfficeMode } from "@site/src/data/office-scene";

export type NightHolder = "dragon" | "show";

export type DayNight = {
  readonly first: OfficeMode;
  readonly later: "coming" | "here" | "lost";
  readonly clock: OfficeMode;
  readonly choice: OfficeMode | null;
  readonly holders: readonly NightHolder[];
};

export type DayNightEvent =
  | { type: "press" }
  | { type: "clock"; mode: OfficeMode }
  | { type: "hold"; by: NightHolder; on: boolean }
  | { type: "later"; is: "here" | "lost" };

export const otherMode = (mode: OfficeMode): OfficeMode => (mode === "day" ? "night" : "day");

export function startsWith(clock: OfficeMode): DayNight {
  return { first: clock, later: "coming", clock, choice: null, holders: [] };
}

export const chosenOf = ({ clock, choice }: DayNight): OfficeMode => choice ?? clock;

const wantedOf = (state: DayNight): OfficeMode => (state.holders.length > 0 ? "night" : chosenOf(state));

export function shownOf(state: DayNight): OfficeMode {
  return state.later === "here" ? wantedOf(state) : state.first;
}

export function isAwaited(state: DayNight): boolean {
  return state.later === "coming" && (wantedOf(state) !== state.first || chosenOf(state) !== state.first);
}

export function dayNight(state: DayNight, event: DayNightEvent): DayNight {
  switch (event.type) {
    case "press":
      if (state.later === "lost") return state;
      return { ...state, holders: [], choice: isAwaited(state) ? state.first : otherMode(shownOf(state)) };
    case "clock":
      return { ...state, clock: event.mode };
    case "hold": {
      const others = state.holders.filter((holder) => holder !== event.by);
      return { ...state, holders: event.on ? [...others, event.by] : others };
    }
    case "later":
      return { ...state, later: event.is };
  }
}
