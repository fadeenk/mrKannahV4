import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type JSX,
  type RefObject,
} from "react";
import { createPortal, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  CanvasTexture,
  Color,
  MathUtils,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  Quaternion,
  SRGBColorSpace,
  SpriteMaterial,
  Vector3,
  type Object3D,
  type Sprite,
} from "three";
import { setCursor } from "./primitives";
import {
  CLICK_SLOP_PX,
  MESH_RAYCAST,
  RAYCAST_NONE,
  type PlaygroundActions,
} from "./playground-shared";
import { spring, stepSpring } from "./spring";

/** How far the orb rises off its stand, in metres. */
const RISE = 0.055;
/** Idle turntable speed in radians per second, matching the bonsai's plinth. */
const IDLE_SPIN_RATE = 0.22;
/** Faster spin while the power-up glow holds. */
const ACTIVE_SPIN_RATE = 1.4;
const HOLD_ACTIVE = 3.2;
const HOLD_REDUCED = 1;
const HIT_RADIUS = 0.068;
const UP = new Vector3(0, 1, 0);
/** Rich warm amber in linear RGB so the orb glows orange at night without washing out the four red stars. */
const AMBER = new Color().setRGB(1.0, 0.34, 0.025);
const scratch = new Vector3();

function makeHaloTexture(): CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, "rgba(255, 150, 40, 0.68)");
    g.addColorStop(0.3, "rgba(255, 126, 22, 0.56)");
    g.addColorStop(0.64, "rgba(255, 110, 12, 0.2)");
    g.addColorStop(1, "rgba(255, 100, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

type PlaygroundDragonBallProps = {
  scene: Object3D;
  interactive: boolean;
  reduced: boolean;
  nightMix: number;
  actions: RefObject<PlaygroundActions>;
};

/** The 4-star Dragon Ball: idle slow spin on its stand, soft amber glow at night; click to glow brighter, rise and spin fast. */
export default function PlaygroundDragonBall({
  scene,
  interactive,
  reduced,
  nightMix,
  actions,
}: PlaygroundDragonBallProps): JSX.Element {
  const gl = useThree((s) => s.gl);
  const node = useMemo(() => scene.getObjectByName("DYN_dragonball") ?? null, [scene]);
  const parent = node?.parent ?? scene;
  const toScene = useMemo(() => {
    scene.updateWorldMatrix(true, true);
    return scene.matrixWorld.clone().invert().multiply(parent.matrixWorld);
  }, [scene, parent]);

  const haloRef = useRef<Sprite>(null);
  const hitRef = useRef<Mesh>(null);
  const orbRef = useRef<MeshPhysicalMaterial | null>(null);
  const origin = useRef({ pos: new Vector3(), quat: new Quaternion() });

  const halo = useMemo(() => {
    const map = makeHaloTexture();
    const material = new SpriteMaterial({
      map,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
      visible: false,
    });
    return { map, material };
  }, []);
  useEffect(
    () => () => {
      halo.material.dispose();
      halo.map.dispose();
    },
    [halo],
  );

  const anim = useRef({
    clock: 0,
    activeUntil: -1,
    hovered: false,
    lift: spring(0),
    glow: spring(0),
    angle: 0,
    spinSpeed: 0,
    baseEmissive: new Color(0, 0, 0),
    baseIntensity: 1,
  });

  useLayoutEffect(() => {
    const state = anim.current;
    state.lift = spring(0);
    state.glow = spring(0);
    state.angle = 0;
    state.spinSpeed = 0;
    state.activeUntil = -1;
    state.hovered = false;
    if (!node) return;
    origin.current.pos.copy(node.position);
    origin.current.quat.copy(node.quaternion);
    const physical: MeshPhysicalMaterial[] = [];
    node.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) if (m instanceof MeshPhysicalMaterial) physical.push(m);
    });
    orbRef.current =
      physical.find((m) => (m.name ?? "").includes("DragonBallAmber")) ?? physical[0] ?? null;
    if (orbRef.current) {
      state.baseEmissive.copy(orbRef.current.emissive);
      state.baseIntensity = orbRef.current.emissiveIntensity;
    }
    if (hitRef.current) hitRef.current.position.copy(scratch.copy(node.position).applyMatrix4(toScene));
    return () => {
      const pos = origin.current.pos;
      const quat = origin.current.quat;
      node.position.copy(pos);
      node.quaternion.copy(quat);
      const mat = orbRef.current;
      if (mat) {
        mat.emissive.copy(state.baseEmissive);
        mat.emissiveIntensity = state.baseIntensity;
      }
      orbRef.current = null;
      state.hovered = false;
    };
  }, [node, toScene]);

  const trigger = useCallback(() => {
    const state = anim.current;
    const hold = reduced ? HOLD_REDUCED : HOLD_ACTIVE;
    state.activeUntil = Math.max(state.activeUntil, state.clock + hold);
  }, [reduced]);

  useEffect(() => {
    actions.current.powerUp = trigger;
    return () => {
      if (actions.current.powerUp === trigger) actions.current.powerUp = null;
    };
  }, [actions, trigger]);

  useEffect(() => {
    if (interactive) return;
    anim.current.hovered = false;
    setCursor(gl.domElement, "");
  }, [interactive, gl]);

  useEffect(() => () => setCursor(gl.domElement, ""), [gl]);

  useFrame((state, delta) => {
    const s = anim.current;
    const dt = Math.min(Math.max(delta, 0), 0.1);
    s.clock = state.clock.elapsedTime;
    if (!node) return;
    const active = s.clock < s.activeUntil;
    const targetLift = active ? 1 : 0;
    const hoverGlow = s.hovered && interactive ? 0.5 : 0;
    const nightRestGlow = Math.max(0, Math.min(1, nightMix)) * 0.6;
    const targetGlow = active ? 1 : Math.max(hoverGlow, nightRestGlow);
    const lift = stepSpring(s.lift, targetLift, dt, active ? 40 : 26, active ? 14 : 15, reduced);
    const glow = stepSpring(s.glow, targetGlow, dt, 80, 16, reduced);
    if (reduced) {
      s.spinSpeed = 0;
      s.angle = 0;
    } else {
      // Idle: a slow turntable turn like the bonsai. Hold: faster spin, then ease back down.
      const targetSpeed = active ? ACTIVE_SPIN_RATE : IDLE_SPIN_RATE;
      s.spinSpeed = MathUtils.damp(s.spinSpeed, targetSpeed, active ? 5 : 3, dt);
      s.angle += s.spinSpeed * dt;
      if (s.angle > Math.PI * 2) s.angle -= Math.PI * 2;
    }

    const pulsing = active || (s.hovered && interactive);
    const pulse = reduced || !pulsing ? 1 : 0.88 + 0.12 * Math.sin(s.clock * 5.4);
    const bob = reduced ? 0 : Math.sin(s.clock * 2.2) * 0.008 * lift;
    node.position.copy(origin.current.pos);
    node.position.y += RISE * lift + bob;
    node.quaternion.setFromAxisAngle(UP, s.angle).multiply(origin.current.quat);

    const mat = orbRef.current;
    if (mat) {
      if (glow > 0.001) {
        mat.emissive.copy(AMBER);
        // 0.6 * 0.75 = 0.45 at night rest, matching render_lookdev.py db_emit = 0.45.
        mat.emissiveIntensity = glow * 0.75 * pulse;
      } else {
        mat.emissive.copy(s.baseEmissive);
        mat.emissiveIntensity = 0;
      }
    }
    const haloFactor = pulsing ? 0.72 : 0.28;
    halo.material.opacity = glow * haloFactor * (reduced || !pulsing ? 1 : 0.86 + 0.14 * Math.sin(s.clock * 4.6));
    halo.material.visible = glow > 0.012;
    scratch.copy(node.position).applyMatrix4(toScene);
    if (haloRef.current) {
      haloRef.current.position.copy(scratch);
      haloRef.current.scale.setScalar(0.155 + 0.04 * lift + 0.015 * glow);
    }
    if (hitRef.current) hitRef.current.position.copy(scratch);
  });

  const allow = (e: ThreeEvent<PointerEvent | MouseEvent>): boolean => {
    if (!interactive) return false;
    e.stopPropagation();
    return true;
  };

  return createPortal(
    <>
      <mesh
        ref={hitRef}
        position={node?.position}
        raycast={interactive ? MESH_RAYCAST : RAYCAST_NONE}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          if (!allow(e)) return;
          anim.current.hovered = true;
          setCursor(gl.domElement, "pointer");
        }}
        onPointerOut={() => {
          if (!anim.current.hovered) return;
          anim.current.hovered = false;
          setCursor(gl.domElement, "");
        }}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => {
          allow(e);
        }}
        onPointerDown={(e: ThreeEvent<PointerEvent>) => {
          allow(e);
        }}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          if (!allow(e) || e.delta > CLICK_SLOP_PX) return;
          trigger();
        }}
      >
        <sphereGeometry args={[HIT_RADIUS, 20, 14]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
      <sprite ref={haloRef} material={halo.material} raycast={RAYCAST_NONE} />
    </>,
    scene,
  );
}
