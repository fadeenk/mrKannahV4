import { AdditiveBlending, InstancedBufferAttribute, InstancedBufferGeometry, PlaneGeometry } from "three";
import { Mesh, MeshBasicNodeMaterial, type Node } from "three/webgpu";
import {
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  clamp,
  exp,
  float,
  Fn,
  fract,
  instancedBufferAttribute,
  max,
  mix,
  positionGeometry,
  sin,
  smoothstep,
  step,
  varying,
  vec3,
  vec4,
} from "three/tsl";
import { ROOM } from "@site/src/data/office-world";
import type { AirLight } from "./air";
import type { Levels } from "./levels";
import { pixelAt } from "./pixel-size.ts";

type V3 = Node<"vec3">;

/** Edge of the cube of dust that travels with the camera, metres. */
const BOX = 2.6;
const BRIGHTEST = 0.3;

/**
 * Soft specks that drift in the air and show only where the lamp's beam or the window's light passes. The specks sit in a cube
 * that wraps around the camera, so a fixed number of them fills the whole room.
 */
export class Dust {
  readonly mesh: Mesh;
  private readonly material = new MeshBasicNodeMaterial();

  constructor(count: number, levels: Levels, air: AirLight) {
    const quad = new PlaneGeometry(2, 2);
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.getAttribute("position"));
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
    const seedAttribute = new InstancedBufferAttribute(seeds, 4);
    geometry.setAttribute("seed", seedAttribute);
    geometry.instanceCount = count;

    const seed = instancedBufferAttribute<"vec4">(seedAttribute, "vec4");
    const t = levels.time;
    // Each speck rides its own slow loops; the sum never repeats in view.
    const phase = seed.xyz.mul(Math.PI * 2);
    const drift = vec3(
      sin(t.mul(0.11).add(phase.y)).mul(0.09).add(sin(t.mul(0.37).add(phase.z)).mul(0.02)),
      sin(t.mul(0.07).add(phase.x)).mul(0.08).sub(t.mul(seed.w.mul(0.004).add(0.001))),
      sin(t.mul(0.09).add(phase.x.mul(1.7))).mul(0.09).add(sin(t.mul(0.31).add(phase.y)).mul(0.02)),
    );
    const at = Fn(() => {
      const free = seed.xyz.mul(BOX).add(drift);
      const local = fract(free.sub(cameraPosition).div(BOX)).sub(0.5).mul(BOX);
      return cameraPosition.add(local);
    })();
    const centre = varying(at) as unknown as V3;
    const view = cameraViewMatrix.mul(vec4(at, 1));
    const distance = varying(view.z.negate());

    // A real speck is far smaller than a pixel: draw it no smaller than one, and dim it by the area it gained.
    // Close to the lens it goes out of focus and grows into a soft disc.
    const real = mix(0.00022, 0.0007, seed.w.mul(seed.w).mul(seed.w));
    const blurred = clamp(float(0.3).sub(view.z.negate()), 0, 1).mul(0.012);
    const smallest = pixelAt(view.z.negate()).mul(1.7);
    const radius = max(real.add(blurred), smallest);
    const share = varying(real.mul(real).div(radius.mul(radius)));

    this.material.vertexNode = cameraProjectionMatrix.mul(view.add(vec4(positionGeometry.xy.mul(radius), 0, 0)));
    const corner = varying(positionGeometry.xy);
    this.material.fragmentNode = Fn(() => {
      const r = corner.length();
      const disc = exp(r.mul(r).mul(-3.4)).sub(0.033).max(0);
      const lamp = levels.lampColor.mul(air.lampAt(centre, true)).mul(3.2);
      // The moon's shaft is too faint to see in the air, so specks in it would be white dots in the dark.
      const shaft = air.shaftColor().mul(air.windowAt(centre)).mul(levels.night.oneMinus().mul(3));
      const inRoom = step(vec3(...ROOM.min), centre).mul(step(centre, vec3(...ROOM.max)));
      const edge = smoothstep(BOX / 2, BOX / 2 - 0.5, distance).mul(smoothstep(0.03, 0.09, distance));
      // No speck outshines the beam it drifts in.
      const light = lamp.add(shaft).mul(share).mul(9).min(vec3(BRIGHTEST)).mul(disc).mul(edge);
      return vec4(light.mul(inRoom.x.mul(inRoom.y).mul(inRoom.z)), 1);
    })();
    this.material.transparent = true;
    this.material.blending = AdditiveBlending;
    this.material.depthWrite = false;
    this.material.name = "Dust";

    this.mesh = new Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this.mesh.name = "Dust";
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
