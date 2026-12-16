import React, { useMemo, useRef, useState, type JSX } from "react";
import { ContactShadows } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Box3, Matrix4, OrthographicCamera, type Group, type Object3D } from "three";

type MoverShadowsProps = {
  /** Root of the GLB; boxes are measured in its space. */
  root: Object3D;
  movers: Object3D[];
};

/** Layer only the movers render on, so the shadow cameras skip the baked shell (its shadows are in the bake). */
export const MOVER_LAYER = 5;
const MARGIN = 0.12;
const HOLD_SECONDS = 0.4;

type Surface = { y: number; minX: number; maxX: number; minZ: number; maxZ: number };

/** Groups movers by the height they rest at (floor, desk, credenza), one shadow plane per height. */
function surfaces(root: Object3D, movers: Object3D[]): Surface[] {
  root.updateMatrixWorld(true);
  const toRoot = new Matrix4().copy(root.matrixWorld).invert();
  const found: Surface[] = [];
  for (const m of movers) {
    const box = new Box3().setFromObject(m).applyMatrix4(toRoot);
    const s = found.find((f) => Math.abs(f.y - box.min.y) < 0.05);
    if (s) {
      s.minX = Math.min(s.minX, box.min.x);
      s.maxX = Math.max(s.maxX, box.max.x);
      s.minZ = Math.min(s.minZ, box.min.z);
      s.maxZ = Math.max(s.maxZ, box.max.z);
    } else {
      found.push({ y: box.min.y, minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z });
    }
  }
  return found;
}

const rootInverse = new Matrix4();
const local = new Matrix4();

/** A checksum of the movers' matrices in root space: it changes when any of them moves, not with the parallax. */
function signature(root: Object3D, movers: Object3D[]): number {
  rootInverse.copy(root.matrixWorld).invert();
  let sum = 0;
  for (const m of movers) {
    const e = local.multiplyMatrices(rootInverse, m.matrixWorld).elements;
    sum += e[12] * 1.3 + e[13] * 1.7 + e[14] * 1.1 + e[0] + e[5] * 0.7 + e[10] * 0.9 + e[4] * 0.3;
  }
  return sum;
}

/**
 * Contact shadows under the resting movers. They render once (frames=1) and re-render only
 * while a mover moves, as drei advises: ContactShadows is "rather expensive".
 */
export default function MoverShadows({ root, movers }: MoverShadowsProps): JSX.Element {
  const planes = useMemo(() => surfaces(root, movers), [root, movers]);
  const [moving, setMoving] = useState(false);
  const last = useRef<number | null>(null);
  const still = useRef(0);

  useFrame((_, delta) => {
    const sig = signature(root, movers);
    if (last.current !== null && Math.abs(sig - last.current) > 1e-5) still.current = 0;
    else still.current += delta;
    last.current = sig;
    const next = still.current < HOLD_SECONDS;
    if (next !== moving) setMoving(next);
  });

  return (
    <>
      {planes.map((p, i) => (
        <ContactShadows
          key={i}
          ref={(g: Group | null) => {
            g?.traverse((o) => {
              if (o instanceof OrthographicCamera) o.layers.set(MOVER_LAYER);
            });
          }}
          frames={moving ? Infinity : 1}
          position={[(p.minX + p.maxX) / 2, p.y + 0.002, (p.minZ + p.maxZ) / 2]}
          scale={[p.maxX - p.minX + MARGIN * 2, p.maxZ - p.minZ + MARGIN * 2]}
          far={0.35}
          blur={2.2}
          opacity={0.55}
          resolution={256}
        />
      ))}
    </>
  );
}
