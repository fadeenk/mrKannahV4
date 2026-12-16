import React, { useState, type JSX } from "react";
import type { OfficeNextMode } from "@site/src/data/office-next";
import styles from "./styles.module.css";

type PosterProps = {
  /** URL of poster-<mode>.webp, already through useBaseUrl. */
  src: string;
  mode: OfficeNextMode;
  /** False fades it out once the 3D view is ready. */
  visible: boolean;
  /** True when the poster is the content (fallback), not a loading placeholder. */
  meaningful?: boolean;
};

/**
 * The Cycles render from the overview camera: the loading placeholder (fast LCP) and the fallback.
 * It hides itself when the file is missing.
 */
export default function Poster({ src, mode, visible, meaningful = false }: PosterProps): JSX.Element | null {
  const [missing, setMissing] = useState<string | null>(null);
  if (missing === src) return null;
  return (
    <img
      key={src}
      className={styles.poster}
      data-visible={visible}
      data-mode={mode}
      src={src}
      alt={meaningful ? "A rendered view of Fadee Kannah's studio office." : ""}
      aria-hidden={meaningful ? undefined : true}
      fetchPriority="high"
      decoding="async"
      onError={() => setMissing(src)}
    />
  );
}
