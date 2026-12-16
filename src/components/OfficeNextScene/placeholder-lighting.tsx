import React, { type JSX } from "react";
import type { OfficeNextMode } from "@site/src/data/office-next";

type PlaceholderLightingProps = { mode: OfficeNextMode };

/**
 * Realtime lights for the placeholder model, which has no lightmaps. The baked path uses none.
 * Positions are in three.js space: the window wall is the plane Z = 0, the desk wall X = 0.
 */
export default function PlaceholderLighting({ mode }: PlaceholderLightingProps): JSX.Element {
  if (mode === "night") {
    return (
      <>
        <ambientLight color="#3a4766" intensity={0.35} />
        <hemisphereLight args={["#2b3a5c", "#0d1016", 0.35]} />
        {/* moonlight through the window */}
        <directionalLight color="#8fa6d6" intensity={0.5} position={[1.5, 3.2, 3]} />
        {/* mint corner LED bar */}
        <pointLight color="#25c2a0" intensity={1.6} distance={0} decay={2} position={[0.32, 0.9, -0.32]} />
        <pointLight color="#25c2a0" intensity={0.8} distance={0} decay={2} position={[0.32, 1.9, -0.32]} />
        {/* monitor glow */}
        <pointLight color="#bfe3ff" intensity={0.9} distance={0} decay={2} position={[0.5, 1.15, -1.44]} />
      </>
    );
  }
  return (
    <>
      <ambientLight color="#fff7ec" intensity={0.45} />
      <hemisphereLight args={["#fffaf0", "#b9a58a", 1.25]} />
      {/* sun from the window side, high and warm */}
      <directionalLight color="#fff1dc" intensity={2.2} position={[2.4, 4.2, 2.6]} />
      {/* cool fill from the open side of the cutaway */}
      <directionalLight color="#dfe8ff" intensity={0.6} position={[6, 3, -5]} />
    </>
  );
}
