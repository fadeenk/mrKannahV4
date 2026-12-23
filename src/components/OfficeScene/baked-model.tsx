import React, {
  Suspense,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type ReactNode,
  type RefObject,
} from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import {
  Color,
  MathUtils,
  Mesh,
  type Material,
  type MeshBasicMaterial,
  type MeshPhysicalMaterial,
  type MeshStandardMaterial,
  type Object3D,
  type Texture,
  type WebGLRenderer,
} from "three";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { CONTACT_SHADOW_MOVER, lightmapUrl, moverDayLight } from "@site/src/data/office-scene";
import {
  createBakedMaterial,
  createBakedShared,
  createGlassMaterial,
  createMetalMaterial,
  isGlassSource,
  isMetalSource,
  prepareLightmap,
  setLightmap,
  shadeUnderside,
  tintNightLight,
  type BakedShared,
  type EmitterKind,
  type LightmapKind,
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

type RealtimeEntry = {
  material: MeshStandardMaterial | MeshPhysicalMaterial;
  highlight: { value: number };
};

type LitMover = { material: MeshStandardMaterial; dayLight: number };

type Prepared = {
  shared: BakedShared;
  atlases: string[];
  byAtlas: Map<string, MeshBasicMaterial[]>;
  highlights: Map<PickZone, { value: number; hover: number }>;
  realtime: RealtimeEntry[];
  litMovers: LitMover[];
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

/** Linear colour of the light on some metals at night, set so the platters' gold and the pale keys match the Cycles night render. */
const PLATTER_NIGHT_LIGHT = new Color(0.69, 0.79, 0.54);
const KEY_NIGHT_LIGHT = new Color(3.2, 3.25, 2.95);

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
  const glowLmScale = typeof scene.userData.glowLmScale === "number" ? scene.userData.glowLmScale : 5;
  const shared = createBakedShared(lmMax, glowLmScale);
  const byKey = new Map<string, Material>();
  const byAtlas = new Map<string, MeshBasicMaterial[]>();
  const highlights = new Map<PickZone, { value: number; hover: number }>();
  const realtime: RealtimeEntry[] = [];
  const litMovers: LitMover[] = [];
  const shadowMovers: Object3D[] = [];

  scene.traverse((o) => {
    if (o.userData.dynamic === true) {
      if (CONTACT_SHADOW_MOVER.test(o.name)) shadowMovers.push(o);
      const dayLight = moverDayLight(o.name);
      if (dayLight !== null) {
        o.traverse((part) => {
          if (!(part instanceof Mesh)) return;
          const material = part.material as MeshStandardMaterial;
          if (o.name === "DYN_ball") shadeUnderside(material, shared.uNightMix);
          litMovers.push({ material, dayLight });
        });
      }
    }
    if (!(o instanceof Mesh)) return;
    if (inherited<boolean>(o, "dynamic", scene) === true) {
      o.layers.enable(MOVER_LAYER);
      return;
    }
    const atlas = inherited<string>(o, "lm", scene);
    if (!atlas || Array.isArray(o.material)) return;
    const source = (o.userData.sourceMaterial ??= o.material) as Material;
    // The Playground camera sees the DJ deck almost edge-on, where plain mipmaps smear its print.
    const map = (source as MeshStandardMaterial).map;
    if (map && o.userData.hl === "dj") map.anisotropy = 8;
    const zone = zoneOf(o);
    const emitter = inherited<EmitterKind>(o, "emitter", scene) ?? null;
    const key = `${zone ?? "room"}|${source.uuid}|${atlas}|${emitter ?? ""}`;
    let mat = byKey.get(key);
    if (!mat) {
      let highlight: { value: number; hover: number } = { value: 0, hover: 0 };
      if (zone) {
        highlight = highlights.get(zone) ?? highlight;
        highlights.set(zone, highlight);
      }
      if (!emitter && isGlassSource(source)) {
        const glass = createGlassMaterial(source, highlight);
        mat = glass;
        realtime.push({ material: glass, highlight });
      } else if (!emitter && isMetalSource(source)) {
        const metal = createMetalMaterial(source, highlight);
        if (o.userData.hl === "dj") tintNightLight(metal, shared.uNightMix, PLATTER_NIGHT_LIGHT);
        else if (source.name.startsWith("Keys")) tintNightLight(metal, shared.uNightMix, KEY_NIGHT_LIGHT);
        mat = metal;
        realtime.push({ material: metal, highlight });
      } else {
        mat = createBakedMaterial(source, shared, highlight, emitter);
        byAtlas.set(atlas, [...(byAtlas.get(atlas) ?? []), mat as MeshBasicMaterial]);
      }
      byKey.set(key, mat);
    }
    o.material = mat;
  });

  const result = { shared, atlases: [...byAtlas.keys()].sort(), byAtlas, highlights, realtime, litMovers, shadowMovers };
  prepared.set(scene, result);
  return result;
}

type LightmapSetProps = {
  model: Prepared;
  loader: KTX2Loader;
  kinds: readonly LightmapKind[];
  tier: "high" | "low";
};

/** Loads the given lightmap kinds for every atlas (suspends) and points the baked materials at them. */
function useLightmapSet({ model, loader, kinds, tier }: LightmapSetProps): void {
  const urls = useMemo(
    () => model.atlases.flatMap((a) => kinds.map((k) => lightmapUrl(a, k, tier))),
    [model, kinds, tier],
  );
  const maps = useLoader(loader, urls) as Texture[];
  useLayoutEffect(() => {
    model.atlases.forEach((atlas, i) => {
      kinds.forEach((kind, k) => {
        const texture = prepareLightmap(maps[i * kinds.length + k]);
        for (const mat of model.byAtlas.get(atlas) ?? []) setLightmap(mat, kind, texture);
      });
    });
  }, [model, kinds, maps]);
}

function LateLightmaps(props: LightmapSetProps & { onLoaded: () => void }): null {
  useLightmapSet(props);
  const { onLoaded } = props;
  useEffect(() => onLoaded(), [onLoaded]);
  return null;
}

const FIRST_DAY: readonly LightmapKind[] = ["day"];
const LATE_DAY: readonly LightmapKind[] = ["night", "glow"];
const FIRST_NIGHT: readonly LightmapKind[] = ["night", "glow"];
const LATE_NIGHT: readonly LightmapKind[] = ["day"];
/** Pause after the first frame before the other mode's lightmaps start loading. */
const LATE_DELAY_MS = 400;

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

  // The first view loads only its own mode's lightmaps; the other mode's follow once it shows.
  // Until they arrive, the night mix holds at the first mode.
  const [startNight] = useState(() => nightMix.current.target === 1);
  const [lateReady, setLateReady] = useState(false);
  const [lateLoaded, setLateLoaded] = useState(false);
  useLightmapSet({ model, loader, kinds: startNight ? FIRST_NIGHT : FIRST_DAY, tier: lmTier });

  useLayoutEffect(() => {
    if (!lateLoaded) nightMix.current.lock = startNight ? 1 : 0;
  }, [lateLoaded, nightMix, startNight]);
  const handleLateLoaded = useMemo(
    () => () => {
      nightMix.current.lock = null;
      setLateLoaded(true);
    },
    [nightMix],
  );

  useEffect(() => {
    onReady();
    const id = window.setTimeout(() => setLateReady(true), LATE_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [onReady]);

  const exposure = useRef(gl.toneMappingExposure);
  useEffect(() => {
    const initial = exposure.current;
    return () => {
      gl.toneMappingExposure = initial;
    };
  }, [gl]);

  useFrame(({ scene: root }, delta) => {
    const m = nightMix.current.value;
    const s = model.shared;
    s.uNightMix.value = m;
    s.uLed.value = mixed("led", m);
    s.uMonitor.value = mixed("monitor", m);
    gl.toneMappingExposure = mixed("exposure", m);
    for (const [id, u] of model.highlights) {
      u.hover = settle(u.hover, id === hovered ? 1 : 0, 10, delta);
      u.value = u.hover;
    }
    for (const { material, highlight } of model.realtime) {
      material.emissiveIntensity = 0.16 * highlight.value;
    }
    for (const { material, dayLight } of model.litMovers) {
      // three reads envMapIntensity only from a material that has its own envMap.
      material.envMap = root.environment;
      material.envMapIntensity = MathUtils.lerp(dayLight, 1, m) * root.environmentIntensity;
    }
  });

  return (
    <ModelFrame scene={scene} {...frame}>
      {lateReady ? (
        <Suspense fallback={null}>
          <LateLightmaps
            model={model}
            loader={loader}
            kinds={startNight ? LATE_NIGHT : LATE_DAY}
            tier={lmTier}
            onLoaded={handleLateLoaded}
          />
        </Suspense>
      ) : null}
      {contactShadows && model.shadowMovers.length > 0 ? (
        <MoverShadows root={scene} movers={model.shadowMovers} />
      ) : null}
      {extras(scene)}
    </ModelFrame>
  );
}
