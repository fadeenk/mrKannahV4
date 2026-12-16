import {
  Color,
  DataTexture,
  MeshBasicMaterial,
  NoColorSpace,
  RGBAFormat,
  type Material,
  type Texture,
} from "three";
import { EMITTER_STRENGTH, MINT_HEX, MONITOR_TINT_HEX } from "@site/src/data/office-next";

/**
 * The one blended Day/Night material for static meshes (design/office/v2/RUNTIME_CONTRACT.md):
 *   lm     = mix(day, night, uNightMix)
 *   glow   = glow.r * uLed * MINT + glow.g * uMonitor * MONITOR_TINT
 *   colour = albedo * (lm + glow) + emissive
 * Lightmaps decode as stored² × lmMax. Every instance shares one program; per-mesh state is
 * only the albedo, the atlas textures and the zone's highlight uniform.
 */

type Uniform<T> = { value: T };

export type BakedShared = {
  uNightMix: Uniform<number>;
  uLed: Uniform<number>;
  uMonitor: Uniform<number>;
  uLmMax: Uniform<number>;
};

export type AtlasTextures = { day: Texture; night: Texture; glow: Texture };

export type EmitterKind = "led" | "monitor";

type BakedUniforms = {
  tNight: Uniform<Texture>;
  tGlow: Uniform<Texture>;
  uHighlight: Uniform<number>;
  uEmissive: Uniform<Color>;
  uEmissiveLevel: Uniform<number>;
};

const MINT = new Color(MINT_HEX);
const MONITOR_TINT = new Color(MONITOR_TINT_HEX);
const ONE: Uniform<number> = { value: 1 };

/** 1×1 black stand-in so USE_LIGHTMAP and the uv1 attribute are compiled in before the atlases load. */
function blankLightmap(): Texture {
  const t = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, RGBAFormat);
  t.colorSpace = NoColorSpace;
  t.channel = 1;
  t.needsUpdate = true;
  return t;
}

let blank: Texture | null = null;

export function createBakedShared(lmMax: number): BakedShared {
  return {
    uNightMix: { value: 0 },
    uLed: { value: 0 },
    uMonitor: { value: 0 },
    uLmMax: { value: lmMax },
  };
}

const FRAGMENT_PARS = /* glsl */ `
uniform sampler2D tNight;
uniform sampler2D tGlow;
uniform float uNightMix;
uniform float uLed;
uniform float uMonitor;
uniform float uLmMax;
uniform float uHighlight;
uniform vec3 uMint;
uniform vec3 uMonitorTint;
uniform vec3 uEmissive;
uniform float uEmissiveLevel;
void main() {`;

const LIGHTMAP_BLOCK = /* glsl */ `
	vec3 lmDay = texture2D( lightMap, vLightMapUv ).rgb;
	vec3 lmNight = texture2D( tNight, vLightMapUv ).rgb;
	vec3 lmGlow = texture2D( tGlow, vLightMapUv ).rgb;
	vec3 bakedLm = mix( lmDay * lmDay, lmNight * lmNight, uNightMix ) * uLmMax;
	vec3 bakedGlow = lmGlow * lmGlow * uLmMax;
	reflectedLight.indirectDiffuse += bakedLm + bakedGlow.r * uLed * uMint + bakedGlow.g * uMonitor * uMonitorTint;
`;

const OUTGOING = "vec3 outgoingLight = reflectedLight.indirectDiffuse;";

/** Replaces three's MeshBasicMaterial light-map accumulation (#ifdef USE_LIGHTMAP … #endif). */
const LIGHTMAP_PATTERN = /#ifdef USE_LIGHTMAP\s+vec4 lightMapTexel[\s\S]*?#endif/;

export function createBakedMaterial(
  source: Material,
  shared: BakedShared,
  highlight: Uniform<number>,
  emitter: EmitterKind | null,
): MeshBasicMaterial {
  const src = source as Material & {
    map?: Texture | null;
    alphaMap?: Texture | null;
    color?: Color;
    emissive?: Color;
    emissiveIntensity?: number;
  };
  blank ??= blankLightmap();

  const mat = new MeshBasicMaterial({
    name: `baked:${source.name}`,
    map: src.map ?? null,
    alphaMap: src.alphaMap ?? null,
    color: src.color ? src.color.clone() : new Color(1, 1, 1),
    lightMap: blank,
    transparent: source.transparent,
    opacity: source.opacity,
    alphaTest: source.alphaTest,
    side: source.side,
    depthWrite: source.depthWrite,
    vertexColors: source.vertexColors,
  });

  const emissive = src.emissive ? src.emissive.clone() : new Color(0, 0, 0);
  emissive.multiplyScalar(src.emissiveIntensity ?? 1);
  let level: Uniform<number> = ONE;
  if (emitter === "led") {
    emissive.copy(MINT).multiplyScalar(EMITTER_STRENGTH.led);
    level = shared.uLed;
  } else if (emitter === "monitor") {
    emissive.copy(MONITOR_TINT).multiplyScalar(EMITTER_STRENGTH.monitor);
    level = shared.uMonitor;
  }

  const uniforms: BakedUniforms = {
    tNight: { value: blank },
    tGlow: { value: blank },
    uHighlight: highlight,
    uEmissive: { value: emissive },
    uEmissiveLevel: level,
  };
  mat.userData.baked = uniforms;
  mat.userData.source = source;

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, uniforms, {
      uMint: { value: MINT },
      uMonitorTint: { value: MONITOR_TINT },
    });
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", FRAGMENT_PARS)
      .replace(LIGHTMAP_PATTERN, LIGHTMAP_BLOCK)
      .replace(
        OUTGOING,
        `${OUTGOING}
	outgoingLight += uEmissive * uEmissiveLevel;
	outgoingLight += uMint * 0.16 * uHighlight;`,
      );
  };
  mat.customProgramCacheKey = () => "office-baked-v1";
  return mat;
}

/** Points a baked material at one atlas's day, night and glow lightmaps. */
export function setAtlas(mat: MeshBasicMaterial, atlas: AtlasTextures): void {
  const u = mat.userData.baked as BakedUniforms;
  mat.lightMap = atlas.day;
  u.tNight.value = atlas.night;
  u.tGlow.value = atlas.glow;
}

/** Lightmaps hold encoded linear data on UV1. */
export function prepareLightmap(t: Texture): Texture {
  t.colorSpace = NoColorSpace;
  t.channel = 1;
  t.flipY = false;
  return t;
}

export function isBakedMaterial(m: Material): m is MeshBasicMaterial {
  return m instanceof MeshBasicMaterial && m.userData.baked !== undefined;
}
