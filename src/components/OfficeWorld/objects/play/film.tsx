import React, { useState, type JSX } from "react";
import { soundWanted } from "../../sound/choice";
import styles from "./panels.module.css";

/**
 * A video on YouTube. It starts at once unless the visitor wants calm, and without its sound for a visitor who turned
 * the sound off. Put it last in a panel, because the player holds a dozen stops of its own for the Tab key.
 */
export default function Film({ video, title, calm }: { video: string; title: string; calm: boolean }): JSX.Element {
  // Another address would start the film again, so it keeps the choice that it began with.
  const [silent] = useState(() => !soundWanted());
  const start = calm ? "" : `autoplay=1&${silent ? "mute=1&" : ""}`;
  return (
    <iframe
      className={styles.film}
      src={`https://www.youtube-nocookie.com/embed/${video}?${start}rel=0`}
      title={title}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}
