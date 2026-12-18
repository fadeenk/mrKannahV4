import { useEffect, useMemo, useRef, type JSX } from "react";
import { useFrame } from "@react-three/fiber";
import {
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  type Material,
  type Object3D,
} from "three";
import {
  HINT_TINT_COLOR,
  HINT_TINT_OPACITY,
  hintPulseActive,
  hintPulseLevel,
  hintTargetStrength,
  liveHintTarget,
} from "./hint-pulse";

/** Interactive movers and live-rendered props, grouped by the same keys as the static `hl` extras. */
const MOVER_TARGETS: readonly { key: string; nodes: readonly string[] }[] = [
  { key: "clock", nodes: ["DYN_clock_hour", "DYN_clock_minute", "DYN_clock_second"] },
  { key: "calendar", nodes: ["DYN_calendar_page"] },
  { key: "screen", nodes: ["DYN_screen"] },
  { key: "lanyard", nodes: ["DYN_lanyard"] },
  { key: "badge", nodes: ["DYN_badge"] },
  { key: "ball", nodes: ["DYN_ball"] },
  { key: "dragonball", nodes: ["DYN_dragonball"] },
  { key: "die", nodes: ["DYN_die"] },
  { key: "binder-agi", nodes: ["DYN_binder_agi"] },
  { key: "binder-portico", nodes: ["DYN_binder_portico"] },
  { key: "engcard-assessment", nodes: ["DYN_engcard_assessment"] },
  { key: "engcard-fixed", nodes: ["DYN_engcard_fixed"] },
  { key: "engcard-embedded", nodes: ["DYN_engcard_embedded"] },
  { key: "pincard-luke", nodes: ["DYN_pincard_luke"] },
  { key: "pincard-anthony", nodes: ["DYN_pincard_anthony"] },
  { key: "pincard-cathy", nodes: ["DYN_pincard_cathy"] },
];

const RAYCAST_NONE = (): null => null;

type HelperMaterial = Material & {
  colorWrite?: boolean;
  opacity?: number;
  transparent?: boolean;
  depthWrite?: boolean;
};

function isHelperMaterial(material: Material): boolean {
  const m = material as HelperMaterial;
  if (m.visible === false) return true;
  if (m.colorWrite === false) return true;
  // Invisible hit meshes, glow shells and the drag hint are transparent overlays with no depth write.
  if (m.transparent && (m.opacity ?? 1) < 0.02) return true;
  if (m.transparent && m.depthWrite === false) return true;
  return false;
}

function isHelper(mesh: Mesh): boolean {
  const material = mesh.material;
  if (Array.isArray(material)) return material.every(isHelperMaterial);
  return isHelperMaterial(material);
}

function collectMeshes(target: Object3D, out: Mesh[]): void {
  target.traverseVisible((o) => {
    if (!(o instanceof Mesh)) return;
    if (!o.geometry) return;
    // Troika text uses a custom instanced glyph geometry; a plain tint mesh on it draws garbage quads.
    if ((o.geometry as { isInstancedBufferGeometry?: boolean }).isInstancedBufferGeometry) return;
    if (isHelper(o)) return;
    out.push(o);
  });
}

type HintGlowProps = {
  scene: Object3D;
  reduced: boolean;
};

/**
 * Green tint on the real geometry of every interactive object while the "show what is
 * interactive" pulse runs, and on hover via setHintTargetStrength(key, value). Static props use
 * the meshes carrying the GLB `hl` extra; movers and live replacements use their visible meshes.
 * The overlay lives in its own group under the GLB scene and copies each target's world matrix,
 * so it never adds children to the source meshes (which the badge and cards clone) and reuses
 * their geometry without a second copy in the GLB.
 */
export default function HintGlow({ scene, reduced }: HintGlowProps): JSX.Element | null {
  const material = useRef<MeshBasicMaterial | null>(null);
  const root = useRef<Group | null>(null);
  const overlays = useRef<WeakMap<Mesh, Mesh>>(new WeakMap());
  const created = useRef<Set<Mesh>>(new Set());
  const lit = useRef<Mesh[]>([]);
  const sources = useRef<Mesh[]>([]);
  const frame = useRef(0);
  const tmp = useMemo(() => ({ inverse: new Matrix4() }), []);

  const staticTargets = useMemo(() => {
    const map = new Map<string, Object3D[]>();
    scene.traverse((o) => {
      const key = o.userData?.hl;
      if (typeof key !== "string" || !key) return;
      const list = map.get(key);
      if (list) list.push(o);
      else map.set(key, [o]);
    });
    return map;
  }, [scene]);

  useEffect(() => {
    const mat = new MeshBasicMaterial({
      name: "HintTargetMint",
      color: HINT_TINT_COLOR,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: true,
      side: DoubleSide,
      blending: NormalBlending,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const group = new Group();
    group.name = "HintTintRoot";
    scene.add(group);
    root.current = group;
    material.current = mat;
    overlays.current = new WeakMap();
    created.current = new Set();
    return () => {
      for (const overlay of created.current) overlay.removeFromParent();
      created.current.clear();
      lit.current.length = 0;
      scene.remove(group);
      root.current = null;
      material.current = null;
      mat.dispose();
    };
  }, [scene]);

  useFrame(() => {
    const group = root.current;
    const mat = material.current;
    if (!group || !mat) return;
    const now = performance.now();
    const pulse = hintPulseActive(now) ? hintPulseLevel(now, reduced) : 0;
    const active = lit.current;
    for (const overlay of active) overlay.visible = false;
    active.length = 0;
    let maxStrength = 0;

    // Overlays on transient live rigs (held cards, binders, flip hints) must not outlive their source.
    if (created.current.size > 0 && (frame.current++ & 15) === 0) {
      for (const overlay of [...created.current]) {
        const source = overlay.userData.hintSource as Mesh | undefined;
        let attached = false;
        for (let p: Object3D | null = source ?? null; p; p = p.parent) {
          if (p === scene) {
            attached = true;
            break;
          }
        }
        if (attached) continue;
        if (source) overlays.current.delete(source);
        overlay.removeFromParent();
        created.current.delete(overlay);
        delete overlay.userData.hintSource;
      }
    }

    const light = (key: string, strength: number): void => {
      if (strength <= 0.002) return;
      maxStrength = Math.max(maxStrength, strength);
      const meshes = sources.current;
      meshes.length = 0;
      const staticObjs = staticTargets.get(key);
      if (staticObjs) {
        for (const obj of staticObjs) collectMeshes(obj, meshes);
      }
      for (const target of MOVER_TARGETS) {
        if (target.key !== key) continue;
        for (const name of target.nodes) {
          const live = liveHintTarget(name);
          const obj = live ?? scene.getObjectByName(name);
          if (obj) collectMeshes(obj, meshes);
        }
      }
      for (const source of meshes) {
        let overlay = overlays.current.get(source);
        if (!overlay) {
          overlay = new Mesh(source.geometry, mat);
          overlay.name = `HintTint[${key}]:${source.name || "mesh"}`;
          overlay.userData.hintOverlay = true;
          overlay.userData.hintKey = key;
          overlay.raycast = RAYCAST_NONE;
          overlay.frustumCulled = false;
          overlay.renderOrder = 2;
          overlay.matrixAutoUpdate = false;
          overlay.visible = false;
          group.add(overlay);
          overlays.current.set(source, overlay);
          created.current.add(overlay);
        } else if (overlay.parent !== group) {
          group.add(overlay);
        }
        overlay.userData.hintSource = source;
        if (!overlay.visible) {
          overlay.visible = true;
          active.push(overlay);
        }
      }
    };

    for (const key of staticTargets.keys()) {
      light(key, Math.max(pulse, hintTargetStrength(key)));
    }
    for (const target of MOVER_TARGETS) {
      if (staticTargets.has(target.key)) continue;
      light(target.key, Math.max(pulse, hintTargetStrength(target.key)));
    }
    if (active.length > 0) {
      scene.updateMatrixWorld(true);
      tmp.inverse.copy(scene.matrixWorld).invert();
      for (const overlay of active) {
        const source = overlay.userData.hintSource as Mesh | undefined;
        if (!source) continue;
        overlay.matrix.multiplyMatrices(tmp.inverse, source.matrixWorld);
        overlay.matrixWorldNeedsUpdate = true;
      }
    }
    mat.opacity = maxStrength * HINT_TINT_OPACITY;
  });

  return null;
}
