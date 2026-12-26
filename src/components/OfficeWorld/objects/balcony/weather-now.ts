import type { Weather } from "../../outside/weather";
import { Cell } from "../play/cell";

export type WeatherNow = {
  /** What the night sky does, or is about to do. */
  sky: "rain" | "clear";
  /** The sky is still on its way there. */
  turning: boolean;
  /** The visitor chose it, so it stays. */
  chosen: boolean;
};

/** What the city's panel says about the weather. The reaction in the world writes it. */
export const weatherNow = new Cell<WeatherNow>({ sky: "rain", turning: false, chosen: false });

export function tellWeather({ wish, rain, closed }: Weather): void {
  const chosen = wish.rain !== null;
  const sky = (wish.rain ?? rain.value) > 0.4 ? "rain" : "clear";
  const turning = chosen && (sky === "rain" ? rain.value < 0.7 : closed.value > 0.12);
  const last = weatherNow.read();
  if (last.sky !== sky || last.turning !== turning || last.chosen !== chosen) weatherNow.write({ sky, turning, chosen });
}
