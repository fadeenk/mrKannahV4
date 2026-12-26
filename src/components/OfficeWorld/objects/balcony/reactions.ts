import { weatherOf } from "../../outside/weather";
import type { WorldContext } from "../../scene/feature";
import type { Reaction } from "../types";
import { tellWeather } from "./weather-now";

/** The candle in the lantern goes out, or burns again. */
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

/** The button on the rail. Everything it needs is there already: show/index.ts made it and the button. */
export function startShow({ signals }: WorldContext): Reaction {
  return { use: () => signals.emit("askShow", true) };
}

/** The buttons of the city's panel: "rain" brings rain and "clear" ends it, for the whole visit; "show" starts the fountains. */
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
