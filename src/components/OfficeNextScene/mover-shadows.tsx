import React, { useEffect, useMemo, useRef, type JSX, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  Box3,
  Color,
  Matrix4,
  MeshDepthMaterial,
  OrthographicCamera,
  PlaneGeometry,
  ShaderMaterial,
  WebGLRenderTarget,
  type Group,
  type Object3D,
} from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { HorizontalBlurShader } from "three/examples/jsm/shaders/HorizontalBlurShader.js";
import { VerticalBlurShader } from "three/examples/jsm/shaders/VerticalBlurShader.js";

type MoverShadowsProps = {
  /** Root of the GLB; boxes are measured in its space. */
  root: Object3D;
  movers: Object3D[];
};

/** Layer only the movers render on, so the shadow cameras skip the baked shell (its shadows are in the bake). */
export const MOVER_LAYER = 5;
/** Runtime replacements of movers; their moves and visibility also refresh the shadows. */
export const shadowCasters = new Set<Object3D>();
const MARGIN = 0.12;
const HOLD_SECONDS = 0.4;
const RESOLUTION = 256;
const FAR = 0.35;
/** How far the shadow softens past a caster's footprint, in metres; the footprint itself sits under the caster. */
const BLUR_METRES = 0.03;
const OPACITY = 0.55;

type Surface = { y: number; minX: number; maxX: number; minZ: number; maxZ: number };

/** Height difference within which neighbouring movers share a plane: a binder stacked on another, cards in their stand. */
const STACK_HEIGHT = 0.15;

/**
 * Clusters movers whose footprints meet (within MARGIN) and whose bases sit within STACK_HEIGHT; each
 * cluster gets one plane at its lowest base, so a stacked mover casts onto the surface below instead
 * of a plane floating in mid-air.
 */
function surfaces(root: Object3D, movers: Object3D[]): Surface[] {
  root.updateMatrixWorld(true);
  const toRoot = new Matrix4().copy(root.matrixWorld).invert();
  const boxes = movers
    .map((m) => new Box3().setFromObject(m).applyMatrix4(toRoot))
    .sort((a, b) => a.min.y - b.min.y);
  const found: Surface[] = [];
  for (const box of boxes) {
    const s = found.find(
      (f) =>
        box.min.y - f.y < STACK_HEIGHT &&
        box.min.x < f.maxX + MARGIN &&
        box.max.x > f.minX - MARGIN &&
        box.min.z < f.maxZ + MARGIN &&
        box.max.z > f.minZ - MARGIN,
    );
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

function term(m: Object3D): number {
  const e = local.multiplyMatrices(rootInverse, m.matrixWorld).elements;
  const shown = m.visible ? 0.37 : 0;
  return e[12] * 1.3 + e[13] * 1.7 + e[14] * 1.1 + e[0] + e[5] * 0.7 + e[10] * 0.9 + e[4] * 0.3 + shown;
}

/** A checksum of the casters' matrices in root space and their visibility: it changes when one moves or swaps, not with the parallax. */
function signature(root: Object3D, movers: Object3D[]): number {
  rootInverse.copy(root.matrixWorld).invert();
  let sum = 0;
  for (const m of movers) sum += term(m);
  for (const m of shadowCasters) sum += term(m);
  return sum;
}

const clearColor = new Color();

type ShadowPlaneProps = {
  surface: Surface;
  /** Bumped while a caster moves; the plane re-renders once per new value. */
  version: RefObject<number>;
};

/**
 * One contact-shadow plane, after drei's ContactShadows. Its depth pass sees only MOVER_LAYER, and the
 * blur runs on a full-screen quad: drei blurs with the shadow camera, so a layer-limited camera skips
 * its blur plane and the pass clears the shadow.
 */
function ShadowPlane({ surface, version }: ShadowPlaneProps): JSX.Element {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const group = useRef<Group>(null);
  const rendered = useRef(-1);
  const width = surface.maxX - surface.minX + MARGIN * 2;
  const height = surface.maxZ - surface.minZ + MARGIN * 2;

  const res = useMemo(() => {
    const target = new WebGLRenderTarget(RESOLUTION, RESOLUTION);
    const blurTarget = new WebGLRenderTarget(RESOLUTION, RESOLUTION);
    target.texture.generateMipmaps = blurTarget.texture.generateMipmaps = false;
    const plane = new PlaneGeometry(width, height).rotateX(Math.PI / 2);
    const depth = new MeshDepthMaterial();
    depth.depthTest = depth.depthWrite = false;
    // Black, with alpha falling off with height above the plane.
    depth.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "vec4( vec3( 1.0 - fragCoordZ ), opacity );",
        "vec4( vec3( 0.0 ), 1.0 - fragCoordZ );",
      );
    };
    const horizontal = new ShaderMaterial(HorizontalBlurShader);
    const vertical = new ShaderMaterial(VerticalBlurShader);
    horizontal.depthTest = vertical.depthTest = false;
    const quad = new FullScreenQuad();
    const camera = new OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0, FAR);
    camera.layers.set(MOVER_LAYER);
    return { target, blurTarget, plane, depth, horizontal, vertical, quad, camera };
  }, [width, height]);

  useEffect(
    () => () => {
      res.target.dispose();
      res.blurTarget.dispose();
      res.plane.dispose();
      res.depth.dispose();
      res.horizontal.dispose();
      res.vertical.dispose();
    },
    [res],
  );

  // The blur shaders step amount/256 of the target per tap, over 4 taps each side.
  const amount = ((BLUR_METRES / Math.max(width, height)) * 256) / 4;
  const blur = (amount: number): void => {
    res.quad.material = res.horizontal;
    res.horizontal.uniforms.tDiffuse.value = res.target.texture;
    res.horizontal.uniforms.h.value = amount / 256;
    gl.setRenderTarget(res.blurTarget);
    res.quad.render(gl);
    res.quad.material = res.vertical;
    res.vertical.uniforms.tDiffuse.value = res.blurTarget.texture;
    res.vertical.uniforms.v.value = amount / 256;
    gl.setRenderTarget(res.target);
    res.quad.render(gl);
  };

  useFrame(() => {
    const g = group.current;
    if (!g || rendered.current === version.current) return;
    rendered.current = version.current;
    const background = scene.background;
    const override = scene.overrideMaterial;
    const previous = gl.getRenderTarget();
    gl.getClearColor(clearColor);
    const clearAlpha = gl.getClearAlpha();
    g.visible = false;
    scene.background = null;
    scene.overrideMaterial = res.depth;
    gl.setClearColor(0x000000, 0);
    gl.setRenderTarget(res.target);
    gl.render(scene, res.camera);
    scene.overrideMaterial = override;
    scene.background = background;
    g.visible = true;
    blur(amount);
    blur(amount * 0.4);
    gl.setRenderTarget(previous);
    gl.setClearColor(clearColor, clearAlpha);
  });

  return (
    <group
      ref={group}
      position={[(surface.minX + surface.maxX) / 2, surface.y + 0.002, (surface.minZ + surface.maxZ) / 2]}
      rotation-x={Math.PI / 2}
    >
      <mesh geometry={res.plane} scale={[1, -1, 1]} rotation={[-Math.PI / 2, 0, 0]}>
        <meshBasicMaterial transparent map={res.target.texture} opacity={OPACITY} depthWrite={false} />
      </mesh>
      <primitive object={res.camera} />
    </group>
  );
}

/**
 * Contact shadows under the resting movers. Each plane renders once and re-renders only while
 * a caster moves or swaps visibility: a shadow pass is a full scene render.
 */
export default function MoverShadows({ root, movers }: MoverShadowsProps): JSX.Element {
  const planes = useMemo(() => surfaces(root, movers), [root, movers]);
  const version = useRef(0);
  const last = useRef<number | null>(null);
  const still = useRef(0);

  useFrame((_, delta) => {
    const sig = signature(root, movers);
    if (last.current !== null && Math.abs(sig - last.current) > 1e-5) still.current = 0;
    else still.current += delta;
    last.current = sig;
    if (still.current < HOLD_SECONDS) version.current += 1;
  });

  return (
    <>
      {planes.map((p, i) => (
        <ShadowPlane key={i} surface={p} version={version} />
      ))}
    </>
  );
}
