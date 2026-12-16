import { useEffect, useState } from "react";

export type ModelSource = "probing" | "baked" | "placeholder";

/**
 * Whether the baked office.glb is deployed yet. Until it is, the scene renders the placeholder GLB.
 * Remove this hook with placeholder-model.tsx once the bake ships.
 */
export function useModelSource(bakedUrl: string): ModelSource {
  const [source, setSource] = useState<ModelSource>("probing");

  useEffect(() => {
    const abort = new AbortController();
    fetch(bakedUrl, { method: "HEAD", signal: abort.signal })
      .then((res) => {
        // A dev server or SPA host can answer a missing file with the HTML shell.
        const html = (res.headers.get("content-type") ?? "").includes("text/html");
        setSource(res.ok && !html ? "baked" : "placeholder");
      })
      .catch(() => {
        if (!abort.signal.aborted) setSource("placeholder");
      });
    return () => abort.abort();
  }, [bakedUrl]);

  return source;
}
