import React, { type JSX } from "react";
import { Physics } from "@react-three/rapier";
import LanyardBadge, { type LanyardBadgeProps } from "./lanyard-badge";

type LanyardStageProps = LanyardBadgeProps & {
  paused: boolean;
  /**
   * Mounts the physics badge; otherwise the baked badge and band show (in the overview they turn with the parallax).
   * Set only while the camera rests in a zone: the parallax pivot is neutral there, and Rapier keeps
   * the parent frame it sees when it creates the bodies.
   */
  live: boolean;
};

/**
 * Rapier is loaded in its own chunk, so the scene's first frame does not wait for its wasm.
 * `paused` freezes the simulation in the overview.
 */
export default function LanyardStage({ paused, live, ...badge }: LanyardStageProps): JSX.Element {
  return (
    <Physics paused={paused} timeStep={1 / 60} numSolverIterations={8}>
      {live ? <LanyardBadge {...badge} /> : null}
    </Physics>
  );
}
