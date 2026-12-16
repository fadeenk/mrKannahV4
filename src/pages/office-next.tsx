import React, { lazy, Suspense, type JSX } from "react";
import BrowserOnly from "@docusaurus/BrowserOnly";
import Head from "@docusaurus/Head";
import useBaseUrl from "@docusaurus/useBaseUrl";
import Layout from "@theme/Layout";
import NoIndex from "@site/src/components/NoIndex";
import Poster from "@site/src/components/OfficeNextScene/poster";
import {
  BASIS_PATH,
  MODEL_URL,
  PLACEHOLDER_DRACO_PATH,
  PLACEHOLDER_MODEL_URL,
  posterUrl,
} from "@site/src/data/office-next";
import styles from "./office-next.module.css";

// Temporary route for the phase B rebuild; /office stays live until this replaces it.
const OfficeNextScene = lazy(() => import("@site/src/components/OfficeNextScene"));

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

export default function OfficeNextPage(): JSX.Element {
  const modelUrl = useBaseUrl(MODEL_URL);
  const basisPath = useBaseUrl(BASIS_PATH);
  const placeholderModelUrl = useBaseUrl(PLACEHOLDER_MODEL_URL);
  const placeholderDracoPath = useBaseUrl(PLACEHOLDER_DRACO_PATH);
  const posterDay = useBaseUrl(posterUrl("day"));
  const posterNight = useBaseUrl(posterUrl("night"));
  return (
    <Layout
      title="Studio Office (preview) · Fadee Kannah"
      description="Preview of the rebuilt 3D studio office."
      noFooter
    >
      <NoIndex />
      <Head>
        <link rel="preload" as="image" href={posterDay} fetchPriority="high" />
      </Head>
      <main className={styles.root}>
        <BrowserOnly fallback={<Loading poster={posterDay} />}>
          {() => (
            <Suspense fallback={<Loading poster={posterDay} />}>
              <OfficeNextScene
                assets={{ modelUrl, basisPath, placeholderModelUrl, placeholderDracoPath }}
                posters={{ day: posterDay, night: posterNight }}
              />
            </Suspense>
          )}
        </BrowserOnly>
      </main>
    </Layout>
  );
}
