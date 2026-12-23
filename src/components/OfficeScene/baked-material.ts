import {
  AdditiveBlending,
  Color,
  DataTexture,
  FrontSide,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  RGBAFormat,
  type Material,
  type Texture,
} from "three";
import { EMITTER_STRENGTH, MINT_HEX, MONITOR_SPILL_LINEAR } from "@site/src/data/office-scene";

/**
 * The one blended Day/Night material for static meshes (design/office/v2/RUNTIME_CONTRACT.md):
 *   lm     = mix(day, night, uNightMix)
 *   glow   = glow.r * uLed * MINT + glow.g * uMonitor * MINT + glow.b * uMonitor * MONITOR_SPILL
 *   colour = albedo * (lm + glow) + emissive
 * Day/night lightmaps decode as stored² × lmMax; the glow map as stored³ × lmMax × uGlowScale.
 * Every instance shares one program; per-mesh state is only the albedo, the atlas textures and
 * the zone's highlight uniform.
 */

type Uniform<T> = { value: T };

export type BakedShared = {
  uNightMix: Uniform<number>;
  uLed: Uniform<number>;
  uMonitor: Uniform<number>;
  uLmMax: Uniform<number>;
  uGlowScale: Uniform<number>;
};

export type LightmapKind = "day" | "night" | "glow";

export type EmitterKind = "led" | "monitor" | "inlay";

type BakedUniforms = {
  tNight: Uniform<Texture>;
  tGlow: Uniform<Texture>;
  tEmissive: Uniform<Texture | null>;
  uHighlight: Uniform<number>;
  uEmissive: Uniform<Color>;
  uEmissiveLevel: Uniform<number>;
};

const MINT = new Color(MINT_HEX);
const MONITOR_SPILL = new Color(...MONITOR_SPILL_LINEAR);
const ONE: Uniform<number> = { value: 1 };

/** 1×1 black stand-in: it compiles USE_LIGHTMAP and the uv1 attribute in, and holds a slot until its atlas loads. */
function blankLightmap(): Texture {
  const t = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, RGBAFormat);
  t.colorSpace = NoColorSpace;
  t.channel = 1;
  t.needsUpdate = true;
  return t;
}

let blank: Texture | null = null;

export function createBakedShared(lmMax: number, glowLmScale = 5): BakedShared {
  return {
    uNightMix: { value: 0 },
    uLed: { value: 0 },
    uMonitor: { value: 0 },
    uLmMax: { value: lmMax },
    uGlowScale: { value: glowLmScale },
  };
}

const FRAGMENT_PARS = /* glsl */ `
uniform sampler2D tNight;
uniform sampler2D tGlow;
uniform float uNightMix;
uniform float uLed;
uniform float uMonitor;
uniform float uLmMax;
uniform float uGlowScale;
uniform float uHighlight;
uniform vec3 uMint;
uniform vec3 uSpill;
uniform vec3 uEmissive;
uniform float uEmissiveLevel;
#ifdef BAKED_EMISSIVE_MAP
uniform sampler2D tEmissive;
#endif
void main() {`;

const LIGHTMAP_BLOCK = /* glsl */ `
	vec3 lmDay = texture2D( lightMap, vLightMapUv ).rgb;
	vec3 lmNight = texture2D( tNight, vLightMapUv ).rgb;
	vec3 lmGlow = texture2D( tGlow, vLightMapUv ).rgb;
	vec3 bakedLm = mix( lmDay * lmDay, lmNight * lmNight, uNightMix ) * uLmMax;
	vec3 bakedGlow = lmGlow * lmGlow * lmGlow * uLmMax * uGlowScale;
	reflectedLight.indirectDiffuse += bakedLm + bakedGlow.r * uLed * uMint + bakedGlow.g * uMonitor * uMint + bakedGlow.b * uMonitor * uSpill;
`;

const OUTGOING = "vec3 outgoingLight = reflectedLight.indirectDiffuse;";

const EMISSION = /* glsl */ `${OUTGOING}
	vec3 bakedEmissive = uEmissive * uEmissiveLevel;
	#if defined( BAKED_EMISSIVE_MAP ) && defined( USE_MAP )
		bakedEmissive *= texture2D( tEmissive, vMapUv ).rgb;
	#endif
	outgoingLight += bakedEmissive;
	outgoingLight += uMint * 0.16 * uHighlight;`;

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
    emissiveMap?: Texture | null;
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
  } else if (emitter === "inlay") {
    emissive.copy(MINT).multiplyScalar(EMITTER_STRENGTH.inlay);
    level = shared.uLed;
  } else if (emitter === "monitor") {
    emissive.copy(MINT).multiplyScalar(EMITTER_STRENGTH.monitor);
    level = shared.uMonitor;
    // The backlight panel faces the wall behind the display; its back would show above the display as a slab.
    mat.side = FrontSide;
  }
  const emissiveMap = emitter ? null : (src.emissiveMap ?? null);
  if (emissiveMap) mat.defines = { BAKED_EMISSIVE_MAP: "" };

  const uniforms: BakedUniforms = {
    tNight: { value: blank },
    tGlow: { value: blank },
    tEmissive: { value: emissiveMap },
    uHighlight: highlight,
    uEmissive: { value: emissive },
    uEmissiveLevel: level,
  };
  mat.userData.baked = uniforms;
  mat.userData.source = source;

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, uniforms, {
      uMint: { value: MINT },
      uSpill: { value: MONITOR_SPILL },
    });
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", FRAGMENT_PARS)
      .replace(LIGHTMAP_PATTERN, LIGHTMAP_BLOCK)
      .replace(OUTGOING, EMISSION);
  };
  mat.customProgramCacheKey = () => "office-baked-v4";
  return mat;
}

type RealtimeSource = MeshStandardMaterial;

/** A full metal has no diffuse response, so its diffuse lightmap bakes to black. */
export function isMetalSource(source: Material): source is RealtimeSource {
  return source instanceof MeshStandardMaterial && source.metalness >= 0.8;
}

/** A clear dielectric lens or clock pane: the alpha-blended white veil reads as milky over the room. */
export function isGlassSource(source: Material): source is RealtimeSource {
  return (
    source instanceof MeshStandardMaterial &&
    source.transparent &&
    source.opacity >= 0.2 &&
    source.opacity <= 0.3 &&
    source.metalness <= 0.01 &&
    source.roughness <= 0.1 &&
    Math.min(source.color.r, source.color.g, source.color.b) >= 0.7
  );
}

/**
 * Full metals stay realtime with the scene environment (RESEARCH §3.2): their diffuse bake is
 * black, while Cycles shows the room reflected in them.
 */
export function createMetalMaterial(source: RealtimeSource, highlight: Uniform<number>): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({
    name: `baked:${source.name}`,
    color: source.color.clone(),
    map: source.map ?? null,
    roughness: source.roughness,
    metalness: source.metalness,
    side: source.side,
    transparent: source.transparent,
    opacity: source.opacity,
    alphaTest: source.alphaTest,
    vertexColors: source.vertexColors,
  });
  mat.emissive.copy(MINT);
  mat.emissiveIntensity = 0;
  mat.userData.source = source;
  mat.userData.highlight = highlight;
  return mat;
}

/**
 * At night the metal keeps the environment's brightness and takes `tint` as the light's colour. The
 * environment is the same everywhere in the room, so without this a metal far from the mint LED bar mirrors it.
 */
export function tintNightLight(mat: MeshStandardMaterial, nightMix: Uniform<number>, tint: Color): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNightMix = nightMix;
    shader.uniforms.uNightTint = { value: tint };
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "uniform float uNightMix;\nuniform vec3 uNightTint;\nvoid main() {")
      .replace(
        "#include <lights_fragment_maps>",
        `#include <lights_fragment_maps>
	radiance = mix( radiance, luminance( radiance ) * uNightTint, uNightMix );
	iblIrradiance = mix( iblIrradiance, luminance( iblIrradiance ) * uNightTint, uNightMix );`,
      );
  };
  mat.customProgramCacheKey = () => "office-night-tint";
}

/**
 * Clear glass: no diffuse veil. Additive dielectric specular adds a faint reflection of the
 * environment while the wall, face and hands stay clear behind it. scene.environment sets the
 * env-map intensity, so specularIntensity scales the dielectric reflection.
 */
export function createGlassMaterial(source: RealtimeSource, highlight: Uniform<number>): MeshPhysicalMaterial {
  const mat = new MeshPhysicalMaterial({
    name: `baked:${source.name}`,
    color: 0x000000,
    roughness: Math.max(source.roughness, 0.05),
    metalness: 0,
    ior: 1.5,
    specularIntensity: 0.12,
    transparent: true,
    opacity: 1,
    blending: AdditiveBlending,
    depthWrite: false,
    side: source.side,
  });
  mat.emissive.copy(MINT);
  mat.emissiveIntensity = 0;
  mat.userData.source = source;
  mat.userData.highlight = highlight;
  return mat;
}

/** Fades the day light on the ball's lower half: it rests on the dark rug, while the environment's floor panel is bright. */
export function shadeUnderside(mat: MeshStandardMaterial, nightMix: Uniform<number>): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNightMix = nightMix;
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "uniform float uNightMix;\nvoid main() {")
      .replace(
        "#include <lights_fragment_maps>",
        `#include <lights_fragment_maps>
	iblIrradiance *= mix( smoothstep( -1.5, 0.7, inverseTransformDirection( geometryNormal, viewMatrix ).y ), 1.0, uNightMix );`,
      );
  };
  mat.customProgramCacheKey = () => "office-underside";
}

/** Points one lightmap slot of a baked material at an atlas texture. */
export function setLightmap(mat: MeshBasicMaterial, kind: LightmapKind, texture: Texture): void {
  const u = mat.userData.baked as BakedUniforms;
  if (kind === "day") mat.lightMap = texture;
  else if (kind === "night") u.tNight.value = texture;
  else u.tGlow.value = texture;
}

/** Lightmaps hold encoded linear data on UV1, in the glTF orientation (row 0 is v = 0). */
export function prepareLightmap(t: Texture): Texture {
  t.colorSpace = NoColorSpace;
  t.channel = 1;
  t.flipY = false;
  return t;
}
