import React, { lazy, Suspense, useCallback, useMemo, useState, type JSX } from "react";
import BrowserOnly from "@docusaurus/BrowserOnly";
import Head from "@docusaurus/Head";
import { PageMetadata } from "@docusaurus/theme-common";
import useBaseUrl from "@docusaurus/useBaseUrl";
import Layout from "@theme/Layout";
import useClockLight from "@site/src/components/OfficeScene/clock-light";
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

const TITLE = "Fly a drone through Fadee Kannah’s office studio";
const ABOUT =
  "Fly a small drone through Fadee Kannah’s office studio and out over a made-up Las Vegas Strip, by day or by night. Score goals and start the fountain show.";

const OfficeWorld = lazy(() => import("@site/src/components/OfficeWorld"));

function Loading(): JSX.Element {
  return (
    <div className={styles.loading}>
      <p>{ABOUT}</p>
      <p role="status">Loading the studio…</p>
    </div>
  );
}

function CodeMissing(): JSX.Element {
  const light = useClockLight();
  return <Poster reason="load" night={light === "night"} arrives />;
}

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
  const [codeMissing, setCodeMissing] = useState(false);
  const onCodeMissing = useCallback(() => setCodeMissing(true), []);
  return (
    <Layout title={TITLE} description={ABOUT} noFooter>
      <PageMetadata image="/img/og/office-next.png" />
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
        <meta name="theme-color" content="#0b0e14" />
      </Head>
      <main className={styles.root}>
        <h1 className={styles.heading}>{TITLE}</h1>
        <BrowserOnly fallback={<Loading />}>
          {() =>
            codeMissing ? (
              <CodeMissing />
            ) : (
              <SceneBoundary onError={onCodeMissing}>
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
