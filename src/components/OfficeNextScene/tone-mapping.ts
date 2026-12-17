import { ShaderChunk } from "three";

/**
 * Imported for its side effect by scene-content.tsx: adds the Cycles "AgX - Medium High Contrast"
 * look (contrast 1.2 around middle grey, applied before the sigmoid) to three's AgXToneMapping.
 * Three's AgX log spans 16.5 stops to Blender's 25, so Blender's pivot 0.4 is scaled by 25 / 16.5.
 */
const SIGMOID = "color = agxDefaultContrastApprox( color );";
const LOOK = /* glsl */ `// AgX - Medium High Contrast look, in AgX Log space before the sigmoid.
	const float AgxLookPivot = 0.4 * 25.0 / 16.5;
	color = clamp( ( color - AgxLookPivot ) * 1.2 + AgxLookPivot, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );`;

const chunk = ShaderChunk.tonemapping_pars_fragment;
if (!chunk.includes("AgxLookPivot") && chunk.includes(SIGMOID)) {
  ShaderChunk.tonemapping_pars_fragment = chunk.replace(SIGMOID, LOOK);
}

export {};
