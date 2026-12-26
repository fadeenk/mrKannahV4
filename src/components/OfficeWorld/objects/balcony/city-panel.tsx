import React, { type JSX } from "react";
import { PanelActions, PanelButton, PanelText, PanelTitle } from "../../ui/panel-kit";
import useTouch from "../../ui/use-touch";
import { useCell } from "../play/cell";
import type { PanelProps } from "../types";
import { weatherNow, type WeatherNow } from "./weather-now";

const SAYS: Record<WeatherNow["sky"], { now: string; turning: string }> = {
  rain: { now: "It is raining.", turning: "The clouds close and the rain starts." },
  clear: { now: "The sky is clear.", turning: "The rain stops and the clouds open." },
};

/** What the visitor looks at from the railing, the weather there now, and two buttons to change it. */
export default function CityPanel({ night, act }: PanelProps): JSX.Element {
  const { sky, turning, chosen } = useCell(weatherNow);
  const touch = useTouch();
  return (
    <>
      <PanelTitle note="Seen from a made-up balcony">The Las Vegas Strip</PanelTitle>
      <PanelText>
        This is the Las Vegas Strip, seen from a balcony that does not exist. Code draws every house, light and car in
        your browser while you watch.
      </PanelText>
      <PanelActions>
        <PanelButton strong onClick={() => act("show")}>
          Start the fountain show
        </PanelButton>
      </PanelActions>
      <PanelText>
        Fly past the railing and look back at the house. Then go down to the deck, where some of the things are smaller
        than your drone.
      </PanelText>
      {night ? (
        <>
          <div role="status">
            <PanelText>
              <strong>{turning ? SAYS[sky].turning : SAYS[sky].now}</strong>
              {chosen ? " It stays like this until you change it." : " The weather changes by itself until you choose."}
            </PanelText>
          </div>
          <PanelActions>
            <PanelButton pressed={chosen && sky === "rain"} onClick={() => act("rain")}>
              Let it rain
            </PanelButton>
            <PanelButton pressed={chosen && sky === "clear"} onClick={() => act("clear")}>
              Clear the sky
            </PanelButton>
          </PanelActions>
        </>
      ) : (
        <div role="status">
          <PanelText>
            <strong>The day is dry.</strong> It rains here only at night.{" "}
            {touch ? "Tap Night to change the time of day." : "Press N to change the time of day."}
          </PanelText>
        </div>
      )}
    </>
  );
}
