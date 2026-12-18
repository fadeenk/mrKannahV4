import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type JSX } from "react";
import { Html, useTexture } from "@react-three/drei";
import { createPortal, useThree } from "@react-three/fiber";
import { SRGBColorSpace, ShaderMaterial, type Group, type Object3D, type Texture } from "three";
import type { OfficeZoneId } from "@site/src/data/office";
import DisplayOS, { DISPLAY_PX } from "./display-os";
import { registerHintTarget } from "./hint-pulse";
import { useMover } from "./movers";

/** Screenshots of DisplayOS at its default app (About), day and night. */
const SNAPSHOT = {
  day: "/office-next/screen-day.webp",
  night: "/office-next/screen-night.webp",
} as const;

/** The live page sits this far in front of the snapshot, so the occlusion plane never z-fights it. */
const LIVE_LIFT = 0.0006;
/** The night snapshot is not needed for the first view; it follows the first frame. */
const NIGHT_DELAY_MS = 1200;

function NightSnapshot({ onLoad }: { onLoad: (texture: Texture) => void }): null {
  const texture = useTexture(SNAPSHOT.night) as Texture;
  useEffect(() => {
    texture.anisotropy = 8;
    texture.colorSpace = SRGBColorSpace;
    onLoad(texture);
  }, [texture, onLoad]);
  return null;
}

type DisplayScreenProps = {
  scene: Object3D;
  live: boolean;
  nightMix: number;
  reduced: boolean;
  onRequestZone: (zone: OfficeZoneId) => void;
};

type CanvasStyle = { zIndex: string; position: string; pointerEvents: string };

/**
 * DYN_screen: a day/night snapshot texture, and over it the live DisplayOS through drei
 * Html transform with blending occlusion while `live`. Both share one layout and scale, so the
 * swap shows no jump. The snapshot is not tone-mapped, so it matches the DOM's colours.
 */
export default function DisplayScreen({ scene, live, nightMix, reduced, onRequestZone }: DisplayScreenProps): JSX.Element {
  const pose = useMover(scene, "DYN_screen");
  const day = useTexture(SNAPSHOT.day) as Texture;
  const gl = useThree((s) => s.gl);
  const [nightMap, setNightMap] = useState<Texture | null>(null);
  const [armed, setArmed] = useState(false);
  const target = useRef<Group>(null);
  useEffect(() => {
    const g = target.current;
    return g ? registerHintTarget("DYN_screen", g) : undefined;
  }, []);

  useEffect(() => {
    if (nightMix > 0) setArmed(true);
  }, [nightMix]);
  useEffect(() => {
    const id = window.setTimeout(() => setArmed(true), NIGHT_DELAY_MS);
    return () => window.clearTimeout(id);
  }, []);

  const material = useMemo(() => {
    day.anisotropy = 8;
    // The shader samples raw uniforms, so the sRGB decode must come from the texture itself.
    day.colorSpace = SRGBColorSpace;
    return new ShaderMaterial({
      uniforms: { uDay: { value: day }, uNight: { value: day }, uMix: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uDay;
        uniform sampler2D uNight;
        uniform float uMix;
        varying vec2 vUv;
        void main() {
          gl_FragColor = vec4(mix(texture2D(uDay, vUv).rgb, texture2D(uNight, vUv).rgb, uMix), 1.0);
          #include <colorspace_fragment>
        }`,
      toneMapped: false,
    });
  }, [day]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => {
    if (nightMap) material.uniforms.uNight.value = nightMap;
  }, [material, nightMap]);
  useEffect(() => {
    material.uniforms.uMix.value = nightMix;
  }, [material, nightMix]);

  // drei's blending occlusion restyles the canvas and never restores it; keep the old style
  // (read during render, before Html's layout effect runs) and put it back after the live page.
  const saved = useRef<CanvasStyle | null>(null);
  if (live && !saved.current) {
    const s = gl.domElement.style;
    saved.current = { zIndex: s.zIndex, position: s.position, pointerEvents: s.pointerEvents };
  }
  useLayoutEffect(() => {
    if (!live) return;
    return () => {
      const prev = saved.current;
      saved.current = null;
      if (!prev) return;
      Object.assign(gl.domElement.style, prev);
    };
  }, [live, gl]);

  const width = pose.size.z;
  const height = pose.size.y;
  const front = pose.center.x + pose.size.x / 2;

  return createPortal(
    <group ref={target} position={pose.position} quaternion={pose.quaternion} scale={pose.scale}>
      <group position={[front, pose.center.y, pose.center.z]} rotation={[0, Math.PI / 2, 0]}>
        <mesh material={material} position={[0, 0, 0.0002]}>
          <planeGeometry args={[width, height]} />
        </mesh>
        {live ? (
          <Html
            transform
            occlude="blending"
            distanceFactor={400}
            position={[0, 0, LIVE_LIFT]}
            scale={width / DISPLAY_PX.width}
          >
            <DisplayOS night={nightMix >= 0.5} reduced={reduced} onRequestZone={onRequestZone} />
          </Html>
        ) : null}
      </group>
      {armed ? (
        <Suspense fallback={null}>
          <NightSnapshot onLoad={setNightMap} />
        </Suspense>
      ) : null}
    </group>,
    pose.parent,
  );
}
