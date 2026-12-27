import React, { useEffect, useRef, type JSX, type RefObject } from "react";
import { Stage, type StageEvents, type StageOptions } from "./scene/stage";

type WorldCanvasProps = StageOptions &
  Omit<StageEvents, "calm"> & { night: boolean; calm: boolean; stage: RefObject<Stage | null> };

export default function WorldCanvas(props: WorldCanvasProps): JSX.Element {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const { urls, first, link, forceWebGL, debug, preview, only, stage, night } = props;

  useEffect(() => {
    if (!host.current) return;
    const made = new Stage(
      host.current,
      { urls, first, link, forceWebGL, debug, preview, only },
      {
        onBackend: (backend) => latest.current.onBackend(backend),
        onProgress: (share) => latest.current.onProgress(share),
        onReady: () => latest.current.onReady(),
        onLaterLight: () => latest.current.onLaterLight(),
        onLock: (locked) => latest.current.onLock(locked),
        onError: (error, reason) => latest.current.onError(error, reason),
        onTooSlow: () => latest.current.onTooSlow(),
        calm: () => latest.current.calm,
      },
    );
    stage.current = made;
    return () => {
      stage.current = null;
      made.dispose();
    };
  }, [urls, first, link, forceWebGL, debug, preview, only, stage]);

  useEffect(() => stage.current?.setNight(night), [night, stage]);

  return <div ref={host} style={{ position: "absolute", inset: 0 }} />;
}
