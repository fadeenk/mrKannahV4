import React, { lazy, Suspense, type JSX } from "react";
import BrowserOnly from "@docusaurus/BrowserOnly";
import useBaseUrl from "@docusaurus/useBaseUrl";
import Layout from "@theme/Layout";
import NoIndex from "@site/src/components/NoIndex";
import { DRACO_PATH, MODEL_URL } from "@site/src/data/office-next";
import styles from "./office-next.module.css";

// Temporary route for the phase B rebuild; /office stays live until this replaces it.
const OfficeNextScene = lazy(() => import("@site/src/components/OfficeNextScene"));

function Loading(): JSX.Element {
  return (
    <div className={styles.loading} role="status">
      Loading the studio…
    </div>
  );
}

export default function OfficeNextPage(): JSX.Element {
  const modelUrl = useBaseUrl(MODEL_URL);
  const dracoPath = useBaseUrl(DRACO_PATH);
  return (
    <Layout
      title="Studio Office (preview) · Fadee Kannah"
      description="Preview of the rebuilt 3D studio office."
      noFooter
    >
      <NoIndex />
      <main className={styles.root}>
        <BrowserOnly fallback={<Loading />}>
          {() => (
            <Suspense fallback={<Loading />}>
              <OfficeNextScene modelUrl={modelUrl} dracoPath={dracoPath} />
            </Suspense>
          )}
        </BrowserOnly>
      </main>
    </Layout>
  );
}
