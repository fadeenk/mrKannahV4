import React, { useEffect, useState, type JSX } from "react";
import { coatOf } from "../objects/back/landing-coat.ts";
import { boostLeft, forgetPad, padDark, padNews, wornCoat } from "../objects/back/landing-state";
import { useCell } from "../objects/play/cell";
import { unlocked } from "../scene/skins/unlock.ts";
import styles from "./landing-news.module.css";

/** What the landing pad tells a screen reader, and the dark moment of a start with less motion. */
export default function LandingNews(): JSX.Element {
  const dark = useCell(padDark);
  const [words, setWords] = useState("");

  useEffect(() => {
    let boosted = boostLeft.read() > 0;
    const stops = [
      padNews.listen(() => {
        if (padNews.read() === "landed") setWords(`Landed. Choose a colour${Object.values(unlocked).some((open) => open.read()) ? " or a skin" : ""}.`);
        if (padNews.read() === "leaving") setWords("Taking off.");
      }),
      wornCoat.listen(() => setWords(`The drone is now ${coatOf(wornCoat.read())?.name}.`)),
      boostLeft.listen(() => {
        const on = boostLeft.read() > 0;
        if (on === boosted) return;
        boosted = on;
        if (on) setWords(`Stronger boost for ${boostLeft.read()} seconds.`);
        else if (padNews.read() === "away") setWords("The boost is back to normal.");
      }),
    ];
    return () => stops.forEach((stop) => stop());
  }, []);
  useEffect(() => forgetPad, []);

  return (
    <>
      <p className={styles.spoken} role="status">
        {words}
      </p>
      <div className={styles.dark} data-on={dark} aria-hidden="true" />
    </>
  );
}
