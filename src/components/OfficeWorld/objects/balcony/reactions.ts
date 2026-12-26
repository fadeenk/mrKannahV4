import { weatherOf } from "../../outside/weather";
import type { WorldContext } from "../../scene/feature";
import type { Reaction } from "../types";
import { tellWeather } from "./weather-now";

export function toggleLantern({ levels }: WorldContext): Reaction {
  const { lantern, wish } = weatherOf(levels);
  return {
    use: () => {
      wish.lantern = !(wish.lantern ?? lantern.value > 0.5);
    },
    dispose: () => {
      wish.lantern = null;
    },
  };
}

export function startShow({ signals }: WorldContext): Reaction {
  return { use: () => signals.emit("askShow", true) };
}

export function changeRain({ levels, signals }: WorldContext): Reaction {
  const weather = weatherOf(levels);
  return {
    use: () => undefined,
    act: (action) => {
      if (action === "rain") weather.wish.rain = 1;
      if (action === "clear") weather.wish.rain = 0;
      if (action === "show") signals.emit("askShow", true);
    },
    update: () => tellWeather(weather),
  };
}
