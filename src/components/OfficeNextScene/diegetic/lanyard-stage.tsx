import React, { type JSX } from "react";
import { Physics } from "@react-three/rapier";
import LanyardBadge, { type LanyardBadgeProps } from "./lanyard-badge";

/**
 * Rapier is loaded in its own chunk, so the scene's first frame does not wait for its wasm.
 * `paused` freezes the simulation in the overview while the badge stays at its rest pose.
 */
export default function LanyardStage({ paused, ...badge }: LanyardBadgeProps & { paused: boolean }): JSX.Element {
  return (
    <Physics paused={paused} timeStep={1 / 60} numSolverIterations={8}>
      <LanyardBadge {...badge} />
    </Physics>
  );
}
