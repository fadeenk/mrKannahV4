import React, {
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type JSX,
  type ReactNode,
  type RefObject,
} from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { Mesh, type Material, type MeshBasicMaterial, type Object3D, type Texture, type WebGLRenderer } from "three";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { CONTACT_SHADOW_MOVER, lightmapUrl } from "@site/src/data/office-next";
import {
  createBakedMaterial,
  createBakedShared,
  prepareLightmap,
  setAtlas,
  type BakedShared,
  type EmitterKind,
} from "./baked-material";
import ModelFrame, { settle, zoneOf, type ModelFrameState, type PickZone } from "./model-frame";
import MoverShadows, { MOVER_LAYER } from "./mover-shadows";
import { mixed, type NightMix } from "./night-mix";

type BakedModelProps = ModelFrameState & {
  modelUrl: string;
  basisPath: string;
  /** Builds lightmap URLs from the atlas names in the GLB; `_lo` on the low tier. */
  tier: "high" | "low";
  hovered: PickZone | null;
  nightMix: RefObject<NightMix>;
  contactShadows: boolean;
  onReady: () => void;
  /** Extra scene content rendered in the GLB's space (the diegetic layer). */
  extras: (scene: Object3D) => ReactNode;
};

type Prepared = {
  shared: BakedShared;
  atlases: string[];
  byAtlas: Map<string, MeshBasicMaterial[]>;
  highlights: Map<PickZone, { value: number }>;
  shadowMovers: Object3D[];
};

let ktx2: KTX2Loader | null = null;
let ktx2Renderer: WebGLRenderer | null = null;

/** One KTX2 loader (and transcoder worker pool) for the GLB textures and the lightmaps. */
function useKtx2Loader(basisPath: string): KTX2Loader {
  const gl = useThree((s) => s.gl);
  return useMemo(() => {
    ktx2 ??= new KTX2Loader().setTranscoderPath(basisPath);
    if (ktx2Renderer !== gl) {
      ktx2.detectSupport(gl);
      ktx2Renderer = gl;
    }
    return ktx2;
  }, [gl, basisPath]);
}

function inherited<T>(o: Object3D, key: string, root: Object3D): T | undefined {
  for (let n: Object3D | null = o; n && n !== root.parent; n = n.parent) {
    if (n.userData[key] !== undefined) return n.userData[key] as T;
  }
  return undefined;
}

const prepared = new WeakMap<Object3D, Prepared>();

/**
 * Swaps every static mesh onto the blended baked material, once per loaded scene.
 * Materials are shared per (zone, source material, atlas): merged meshes keep their draw calls,
 * and a zone's materials share one highlight uniform.
 */
function prepare(scene: Object3D): Prepared {
  const cached = prepared.get(scene);
  if (cached) return cached;

  const lmMax = typeof scene.userData.lmMax === "number" ? scene.userData.lmMax : 1;
  const shared = createBakedShared(lmMax);
  const byKey = new Map<string, MeshBasicMaterial>();
  const byAtlas = new Map<string, MeshBasicMaterial[]>();
  const highlights = new Map<PickZone, { value: number }>();
  const shadowMovers: Object3D[] = [];

  scene.traverse((o) => {
    if (o.userData.dynamic === true && CONTACT_SHADOW_MOVER.test(o.name)) shadowMovers.push(o);
    if (!(o instanceof Mesh)) return;
    if (inherited<boolean>(o, "dynamic", scene) === true) {
      o.layers.enable(MOVER_LAYER);
      return;
    }
    const atlas = inherited<string>(o, "lm", scene);
    if (!atlas || Array.isArray(o.material)) return;
    const source = (o.userData.sourceMaterial ??= o.material) as Material;
    const zone = zoneOf(o);
    const emitter = inherited<EmitterKind>(o, "emitter", scene) ?? null;
    const key = `${zone ?? "room"}|${source.uuid}|${atlas}|${emitter ?? ""}`;
    let mat = byKey.get(key);
    if (!mat) {
      let highlight = { value: 0 };
      if (zone) {
        highlight = highlights.get(zone) ?? highlight;
        highlights.set(zone, highlight);
      }
      mat = createBakedMaterial(source, shared, highlight, emitter);
      byKey.set(key, mat);
      byAtlas.set(atlas, [...(byAtlas.get(atlas) ?? []), mat]);
    }
    o.material = mat;
  });

  const result = { shared, atlases: [...byAtlas.keys()].sort(), byAtlas, highlights, shadowMovers };
  prepared.set(scene, result);
  return result;
}

export default function BakedModel({
  modelUrl,
  basisPath,
  tier,
  hovered,
  nightMix,
  contactShadows,
  onReady,
  extras,
  ...frame
}: BakedModelProps): JSX.Element {
  const loader = useKtx2Loader(basisPath);
  const { scene } = useGLTF(modelUrl, false, true, (gltf) => {
    gltf.setKTX2Loader(loader as unknown as Parameters<typeof gltf.setKTX2Loader>[0]);
  });
  const gl = useThree((s) => s.gl);
  const model = useMemo(() => prepare(scene), [scene]);
  // Deferred: while the other tier's lightmaps load, the current ones stay on screen instead of the Suspense fallback.
  const lmTier = useDeferredValue(tier);

  const urls = useMemo(
    () =>
      model.atlases.flatMap((a) => [
        lightmapUrl(a, "day", lmTier),
        lightmapUrl(a, "night", lmTier),
        lightmapUrl(a, "glow", lmTier),
      ]),
    [model, lmTier],
  );
  const maps = useLoader(loader, urls) as Texture[];

  useLayoutEffect(() => {
    model.atlases.forEach((atlas, i) => {
      const [day, night, glow] = maps.slice(i * 3, i * 3 + 3).map(prepareLightmap);
      for (const mat of model.byAtlas.get(atlas) ?? []) setAtlas(mat, { day, night, glow });
    });
  }, [model, maps]);

  useEffect(() => onReady(), [onReady]);

  const exposure = useRef(gl.toneMappingExposure);
  useEffect(() => {
    const initial = exposure.current;
    return () => {
      gl.toneMappingExposure = initial;
    };
  }, [gl]);

  useFrame((_, delta) => {
    const m = nightMix.current.value;
    const s = model.shared;
    s.uNightMix.value = m;
    s.uLed.value = mixed("led", m);
    s.uMonitor.value = mixed("monitor", m);
    gl.toneMappingExposure = mixed("exposure", m);
    for (const [id, u] of model.highlights) {
      u.value = settle(u.value, id === hovered ? 1 : 0, 10, delta);
    }
  });

  return (
    <ModelFrame scene={scene} {...frame}>
      {contactShadows && model.shadowMovers.length > 0 ? (
        <MoverShadows root={scene} movers={model.shadowMovers} />
      ) : null}
      {extras(scene)}
    </ModelFrame>
  );
}
