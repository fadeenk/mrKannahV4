import React, { lazy, Suspense, type JSX } from "react";
import BrowserOnly from "@docusaurus/BrowserOnly";
import Head from "@docusaurus/Head";
import { PageMetadata } from "@docusaurus/theme-common";
import useBaseUrl from "@docusaurus/useBaseUrl";
import Layout from "@theme/Layout";
import Poster from "@site/src/components/OfficeScene/poster";
import {
  BASIS_PATH,
  MODEL_URL,
  posterUrl,
} from "@site/src/data/office-scene";
import styles from "./office.module.css";

const OfficeScene = lazy(() => import("@site/src/components/OfficeScene"));

/** Server render and first paint: the day poster, so the LCP is an image, not the 3D bundle. */
function Loading({ poster }: { poster: string }): JSX.Element {
  return (
    <div className={styles.loading}>
      <Poster src={poster} mode="day" visible />
      <span className={styles.loadingText} role="status">
        Loading the studio…
      </span>
    </div>
  );
}

export default function OfficePage(): JSX.Element {
  const modelUrl = useBaseUrl(MODEL_URL);
  const basisPath = useBaseUrl(BASIS_PATH);
  const posterDay = useBaseUrl(posterUrl("day"));
  const posterNight = useBaseUrl(posterUrl("night"));
  return (
    <Layout
      title="Fadee Kannah’s studio office in 3D"
      description="Look around Fadee Kannah’s studio office in 3D. Open his apps, client case studies and US patents, or play with the board games, DJ deck and Raspberry Pi."
      noFooter
    >
      <PageMetadata image="/img/og/office.png" />
      <Head>
        <link rel="preload" as="image" href={posterDay} fetchPriority="high" />
      </Head>
      <main className={styles.root}>
        <h1 className={styles.heading}>Fadee Kannah’s studio office in 3D</h1>
        <BrowserOnly fallback={<Loading poster={posterDay} />}>
          {() => (
            <Suspense fallback={<Loading poster={posterDay} />}>
              <OfficeScene
                assets={{ modelUrl, basisPath }}
                posters={{ day: posterDay, night: posterNight }}
              />
            </Suspense>
          )}
        </BrowserOnly>
      </main>
    </Layout>
  );
}
