import type { Weather } from "../../outside/weather";
import { Cell } from "../play/cell";

export type WeatherNow = {
  sky: "rain" | "clear";
  turning: boolean;
  chosen: boolean;
};

export const weatherNow = new Cell<WeatherNow>({ sky: "rain", turning: false, chosen: false });

export function tellWeather({ wish, rain, closed }: Weather): void {
  const chosen = wish.rain !== null;
  const sky = (wish.rain ?? rain.value) > 0.4 ? "rain" : "clear";
  const turning = chosen && (sky === "rain" ? rain.value < 0.7 : closed.value > 0.12);
  const last = weatherNow.read();
  if (last.sky !== sky || last.turning !== turning || last.chosen !== chosen) weatherNow.write({ sky, turning, chosen });
}
