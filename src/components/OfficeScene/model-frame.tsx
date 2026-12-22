import React, { useRef, type JSX, type ReactNode, type RefObject } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { MathUtils, Mesh, type Group, type Object3D } from "three";
import type { OfficeZoneId } from "@site/src/data/office";
import { ROOM_CENTER, ZONE_NODE_PREFIX } from "@site/src/data/office-scene";
import { triggerHintPulse } from "./diegetic/hint-pulse";
import { frameStep, smoothStep } from "./frame-motion";
import type { PointerOffset } from "./use-window-pointer";

export type PickZone = Exclude<OfficeZoneId, "overview">;

/** What the scene shell shares with whichever model is loaded. */
export type ModelFrameState = {
  zone: OfficeZoneId;
  reducedMotion: boolean;
  pointer: RefObject<PointerOffset>;
  /** Set while the camera glides between poses. */
  transitioning: RefObject<boolean>;
  /** Set while the visitor drags the overview. */
  dragging: RefObject<boolean>;
  onHover: (zone: PickZone | null) => void;
  onPick: (zone: PickZone) => void;
};

type ModelFrameProps = ModelFrameState & {
  scene: Object3D;
  /** Rendered in the GLB's own space, so it moves with the parallax. */
  children?: ReactNode;
};

const PARALLAX_YAW = 0.045;
const PARALLAX_PITCH = 0.018;
/** A pointer that travels further than this between down and up was a drag, not a click. */
const CLICK_SLOP_PX = 6;

/** Damped approach that lands exactly on the goal, so the scene comes fully to rest. */
export function settle(value: number, goal: number, lambda: number, delta: number): number {
  const next = MathUtils.damp(value, goal, lambda, delta);
  return Math.abs(next - goal) < 1e-4 ? goal : next;
}

export function zoneOf(obj: Object3D | null): PickZone | null {
  for (let o = obj; o; o = o.parent) {
    if (o.name.startsWith(ZONE_NODE_PREFIX)) {
      return o.name.slice(ZONE_NODE_PREFIX.length) as PickZone;
    }
  }
  return null;
}

/** Baked room and zone meshes; runtime prop meshes and movers keep their own materials. */
function isBakedStatic(obj: Object3D): boolean {
  if (!(obj instanceof Mesh)) return false;
  const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
  return mats.some((m) => Boolean(m?.userData.baked || m?.userData.source));
}

/**
 * Pivots the model about the room centre for the pointer parallax, and turns pointer hits into
 * zone hover and pick. The parallax is zero in zones, during camera moves and while dragging,
 * and off with reduced motion; after a drag it eases back in.
 */
export default function ModelFrame({
  scene,
  zone,
  reducedMotion,
  pointer,
  transitioning,
  dragging,
  onHover,
  onPick,
  children,
}: ModelFrameProps): JSX.Element {
  const pivot = useRef<Group>(null);
  const motion = useRef({ weight: 0, weightVelocity: { value: 0 }, x: 0, y: 0 });

  useFrame((_, rawDelta) => {
    const g = pivot.current;
    if (!g) return;
    const delta = frameStep(rawDelta);
    const m = motion.current;
    const active =
      zone === "overview" && !transitioning.current && !dragging.current && !reducedMotion;
    if (reducedMotion) {
      m.weight = 0;
      m.weightVelocity.value = 0;
    } else {
      m.weight = smoothStep(m.weight, active ? 1 : 0, m.weightVelocity, active ? 0.45 : 0.5, delta);
    }
    m.x = settle(m.x, pointer.current.x, 3, delta);
    m.y = settle(m.y, pointer.current.y, 3, delta);
    g.rotation.y = m.x * PARALLAX_YAW * m.weight;
    g.rotation.x = m.y * PARALLAX_PITCH * m.weight;
  });

  const handleMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (dragging.current) return;
    const id = zoneOf(e.object);
    onHover(id && id !== zone ? id : null);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > CLICK_SLOP_PX) return;
    // drei Html panels sit inside R3F's event source: their DOM clicks bubble here and raycast the room.
    if (!(e.nativeEvent.target instanceof HTMLCanvasElement)) return;
    const id = zoneOf(e.object);
    if (id && id !== zone) {
      onPick(id);
      return;
    }
    if (id === zone && !isBakedStatic(e.object)) return;
    triggerHintPulse();
  };

  return (
    <group position={ROOM_CENTER}>
      <group ref={pivot}>
        <group position={[-ROOM_CENTER[0], -ROOM_CENTER[1], -ROOM_CENTER[2]]}>
          <primitive
            object={scene}
            onPointerMove={handleMove}
            onPointerOut={() => onHover(null)}
            onClick={handleClick}
          />
          {children}
        </group>
      </group>
    </group>
  );
}
