import React, { useState, type JSX } from "react";
import { soundWanted } from "../../sound/choice";
import styles from "./panels.module.css";

export default function Film({ video, title, calm }: { video: string; title: string; calm: boolean }): JSX.Element {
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
