import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * Renders DOM UI (a detail panel, backdrop or keyboard controls) in a body child so it can
 * sit above the canvas. `createPortal` cannot cross out of the R3F reconciler.
 */
export default function DomMount({ children }: { children: ReactNode }): null {
  const host = useRef<HTMLDivElement | null>(null);
  const root = useRef<Root | null>(null);
  if (!host.current && typeof document !== "undefined") {
    host.current = document.createElement("div");
  }

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    document.body.appendChild(el);
    const mounted = createRoot(el);
    root.current = mounted;
    return () => {
      mounted.unmount();
      root.current = null;
      el.remove();
    };
  }, []);

  useLayoutEffect(() => {
    root.current?.render(children);
  });

  return null;
}
