import React, { lazy, Suspense, useCallback, useMemo, useState, type JSX } from "react";
import BrowserOnly from "@docusaurus/BrowserOnly";
import Head from "@docusaurus/Head";
import useBaseUrl from "@docusaurus/useBaseUrl";
import Layout from "@theme/Layout";
import NoIndex from "@site/src/components/NoIndex";
import SceneBoundary from "@site/src/components/OfficeScene/scene-boundary";
import Poster from "@site/src/components/OfficeWorld/ui/poster";
import { BASIS_PATH } from "@site/src/data/office-scene";
import {
  DISPLAY_SNAPSHOT,
  DRONE_MODEL_URL,
  PROBES_URL,
  WORLD_LIGHTMAP_DIR,
  WORLD_MODEL_DIR,
} from "@site/src/data/office-world";
import styles from "./office-next.module.css";

const OfficeWorld = lazy(() => import("@site/src/components/OfficeWorld"));

function Loading(): JSX.Element {
  return (
    <div className={styles.loading} role="status">
      Loading the studio…
    </div>
  );
}

/** The flyable office, beside the live /office until Fadee launches it. */
export default function OfficeNextPage(): JSX.Element {
  const models = useBaseUrl(WORLD_MODEL_DIR);
  const drone = useBaseUrl(DRONE_MODEL_URL);
  const probes = useBaseUrl(PROBES_URL);
  const lightmaps = useBaseUrl(WORLD_LIGHTMAP_DIR);
  const basis = useBaseUrl(BASIS_PATH);
  const screenDay = useBaseUrl(DISPLAY_SNAPSHOT.day);
  const screenNight = useBaseUrl(DISPLAY_SNAPSHOT.night);
  const urls = useMemo(
    () => ({ models, drone, probes, lightmaps, basis, screenDay, screenNight }),
    [models, drone, probes, lightmaps, basis, screenDay, screenNight],
  );
  /** The code of the world did not come, so its own poster is missing too. */
  const [missing, setMissing] = useState(false);
  const onMissing = useCallback(() => setMissing(true), []);
  return (
    <Layout
      title="Fly Fadee Kannah’s studio in 3D"
      description="Fly a small drone through Fadee Kannah’s studio office."
      noFooter
    >
      <NoIndex />
      <Head>
        {/* Lets the world fill the screen around a notch; its controls keep to the safe area. */}
        <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
        <meta name="theme-color" content="#0b0e14" />
      </Head>
      <main className={styles.root}>
        <h1 className={styles.heading}>Fly Fadee Kannah’s studio in 3D</h1>
        <BrowserOnly fallback={<Loading />}>
          {() =>
            missing ? (
              <Poster reason="load" night arrives />
            ) : (
              <SceneBoundary onError={onMissing}>
                <Suspense fallback={<Loading />}>
                  <OfficeWorld urls={urls} creditsHref="/office-next/credits" />
                </Suspense>
              </SceneBoundary>
            )
          }
        </BrowserOnly>
      </main>
    </Layout>
  );
}
