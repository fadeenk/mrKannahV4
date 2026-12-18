import type { MeshBasicMaterial, MeshStandardMaterial } from "three";

/**
 * Printed-card shading for the badge faces, shared by the live card planes and the baked
 * `DYN_badge` material. `mapUv` is the UV0 of the printed face; the caller says which end is the
 * top of the card (the live canvas planes run v from the bottom, the GLB map from the top).
 */
const SHADE_FUNCTIONS = /* glsl */ `
varying vec3 vBadgeWorldNormal;
varying vec3 vBadgeWorldPos;

float badgePrintFactor( vec2 uv, vec3 worldNormal, vec3 worldPos ) {
  float t = clamp( uv.y, 0.0, 1.0 );
  float falloff = mix( 1.0, 0.985, t );
  vec2 p = ( uv - 0.5 ) * 2.0;
  float edgeX = smoothstep( 0.92, 1.0, abs( p.x ) );
  float edgeY = smoothstep( 0.92, 1.0, abs( p.y ) );
  float edge = 1.0 - 0.045 * max( edgeX, edgeY ) - 0.02 * edgeX * edgeY;
  // Soft contact shadow under the clip, shifted a little toward the key light's far side.
  vec2 sd = ( uv - vec2( 0.56, 0.075 ) ) / vec2( 0.22, 0.08 );
  float clipShadow = 1.0 - 0.11 * exp( -dot( sd, sd ) );
  float shade = falloff * edge * clipShadow;

  vec3 N = normalize( worldNormal );
  vec3 V = normalize( cameraPosition - worldPos );
  vec3 L = normalize( vec3( 0.6, 0.5, 0.45 ) );
  vec3 H = normalize( L + V );
  float gloss = pow( max( dot( N, H ), 0.0 ), 10.0 );
  // A broad gloss band whose place on the card slides as the card tilts relative to the view.
  float band = uv.x * 0.75 - uv.y * 0.65;
  float bandCentre = 0.12 - N.z * 1.2 - N.y * 0.8;
  float b = ( band - bandCentre ) / 0.34;
  float sheen = gloss * ( 0.35 + 0.65 * exp( -b * b ) ) * 0.065;
  return shade + sheen;
}
`;

const VERTEX_HEAD = /* glsl */ `
varying vec3 vBadgeWorldNormal;
varying vec3 vBadgeWorldPos;
`;

const VERTEX_BODY = /* glsl */ `
	vBadgeWorldNormal = normalize( mat3( modelMatrix ) * normal );
	vBadgeWorldPos = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
`;

const FRAGMENT_HEAD = SHADE_FUNCTIONS;

type PrintableMaterial = MeshBasicMaterial | MeshStandardMaterial;

/**
 * Multiplies the printed colour of `material` by the shared shading and gloss factor. The live
 * planes are unlit basic materials; the baked card is the unlit emissive standard material.
 */
export function applyPrintShading<T extends PrintableMaterial>(material: T, topAtV0: boolean): T {
  if (material.userData.printShaded) return material;
  material.userData.printShaded = true;
  const uvTop = topAtV0 ? "vMapUv" : "vec2( vMapUv.x, 1.0 - vMapUv.y )";
  const basicBlock = /* glsl */ `
	#include <color_fragment>
	{
		vec2 badgeUv = ${uvTop};
		diffuseColor.rgb *= badgePrintFactor( badgeUv, vBadgeWorldNormal, vBadgeWorldPos );
	}
`;
  const standardBlock = /* glsl */ `
	#include <emissivemap_fragment>
	{
		vec2 badgeUv = ${uvTop};
		totalEmissiveRadiance *= badgePrintFactor( badgeUv, vBadgeWorldNormal, vBadgeWorldPos );
	}
`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_HEAD}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n${VERTEX_BODY}`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\n${FRAGMENT_HEAD}`);
    if ("isMeshBasicMaterial" in material) {
      shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", basicBlock);
    } else {
      shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", standardBlock);
    }
  };
  material.customProgramCacheKey = () => `badge-print-${topAtV0 ? "gltf" : "plane"}`;
  material.needsUpdate = true;
  return material;
}
