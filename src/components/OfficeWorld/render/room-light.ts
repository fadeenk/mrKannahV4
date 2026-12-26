import {
  ClampToEdgeWrapping,
  Data3DTexture,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  PerspectiveCamera,
  RGBAFormat,
  Scene,
  UnsignedByteType,
  Vector3,
  type Object3D,
} from "three";
import { CubeRenderTarget, PMREMGenerator, type Node, type WebGPURenderer } from "three/webgpu";
import { clamp, float, Fn, If, max, min, mix, pmremTexture, positionWorld, select, smoothstep, texture3D, vec3 } from "three/tsl";
import { ROOM } from "@site/src/data/office-world";
import type { Levels } from "./levels";
import { compileInto } from "./renderer";

type V3 = Node<"vec3">;
type F = Node<"float">;

const FACES = 6;
const HEADER_BYTES = 36;

/** The baked light at a grid of points in the room (world.py `probes` writes the file). */
export type ProbeGrid = {
  origin: Vector3;
  size: Vector3;
  counts: Vector3;
  day: Data3DTexture;
  night: Data3DTexture;
  glow: Data3DTexture;
};

function volume(rgb: Uint8Array, nx: number, ny: number, nz: number): Data3DTexture {
  const texels = nx * ny * nz;
  const rgba = new Uint8Array(texels * 4);
  for (let i = 0; i < texels; i++) {
    rgba[i * 4] = rgb[i * 3];
    rgba[i * 4 + 1] = rgb[i * 3 + 1];
    rgba[i * 4 + 2] = rgb[i * 3 + 2];
    rgba[i * 4 + 3] = 255;
  }
  const t = new Data3DTexture(rgba, nx, ny, nz);
  t.format = RGBAFormat;
  t.type = UnsignedByteType;
  t.minFilter = t.magFilter = LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

export function parseProbes(buffer: ArrayBuffer): ProbeGrid {
  const [x, y, z, dx, dy, dz, nx, ny, nz] = new Float32Array(buffer, 0, 9);
  const bytes = nx * ny * nz * FACES * 3;
  const map = (i: number): Data3DTexture =>
    volume(new Uint8Array(buffer, HEADER_BYTES + i * bytes, bytes), nx, ny, nz * FACES);
  return {
    origin: new Vector3(x, y, z),
    size: new Vector3(dx * (nx - 1), dy * (ny - 1), dz * (nz - 1)),
    counts: new Vector3(nx, ny, nz),
    day: map(0),
    night: map(1),
    glow: map(2),
  };
}

/** Decodes the lightmaps (square root, cube root for the glow) and mixes the modes. */
export function decodeLight(levels: Levels, day: V3, night: V3, glow: V3): V3 {
  const base = mix(
    day.mul(day).mul(levels.dayMax),
    night.mul(night).mul(levels.nightMax).mul(levels.dim),
    levels.night,
  );
  const lit = glow.mul(glow).mul(glow).mul(levels.glowMax).mul(levels.dim);
  const mint = levels.strips.mul(lit.r.mul(levels.led).add(lit.g.mul(levels.monitor)));
  return base.add(mint).add(levels.spill.mul(lit.b).mul(levels.monitor));
}

/** Light that reaches a surface at `position` facing `normal`, in lightmap units. */
export function probeLight(grid: ProbeGrid, levels: Levels) {
  const { counts } = grid;
  const slab = 1 / FACES;
  const inset = vec3(0.5 / counts.x, 0.5 / counts.y, 0.5 / counts.z);

  const face = (cell: V3, index: F): V3 => {
    const at = vec3(cell.x, cell.y, index.add(cell.z).mul(slab));
    return decodeLight(
      levels,
      texture3D(grid.day, at).level(float(0)).rgb,
      texture3D(grid.night, at).level(float(0)).rgb,
      texture3D(grid.glow, at).level(float(0)).rgb,
    );
  };

  return Fn(([position, normal]: [V3, V3]) => {
    const unit = clamp(position.sub(vec3(grid.origin)).div(vec3(grid.size)), 0, 1);
    // Texel centres: the first probe sits half a texel in, and the clamp keeps the six slabs apart.
    const cell = unit.mul(vec3(1).sub(inset.mul(2))).add(inset).toVar();
    const w = normal.mul(normal).toVar();
    const x = face(cell, select(normal.x.greaterThan(0), float(0), float(1)));
    const y = face(cell, select(normal.y.greaterThan(0), float(2), float(3)));
    const z = face(cell, select(normal.z.greaterThan(0), float(4), float(5)));
    return x.mul(w.x).add(y.mul(w.y)).add(z.mul(w.z));
  });
}

const CAPTURE_AT = new Vector3(1.7, 1.2, -1.5);
/** Past this plane, inside the window's wall, a surface mirrors the sky and not the room. */
const OUTDOORS_Z = 0.1;
/** The world outside the window as a surface there meets it: the light on it, and what it mirrors. */
export type Outdoors = {
  light: (at: V3, normal: V3) => V3;
  sky: (direction: V3) => V3;
};

/** The probes' light indoors, and the light of the open air past the window. */
export function lightAnywhere(grid: ProbeGrid, levels: Levels, outdoors: Outdoors): (at: V3, normal: V3) => V3 {
  const indoors = probeLight(grid, levels);
  return (at, normal) =>
    Fn(() => {
      const out = smoothstep(OUTDOORS_Z - 0.12, OUTDOORS_Z + 0.08, at.z).toVar();
      const light = vec3(0).toVar();
      If(out.lessThan(1), () => {
        light.addAssign(vec3(indoors(at, normal)).mul(float(1).sub(out)));
      });
      If(out.greaterThan(0), () => {
        light.addAssign(outdoors.light(at, normal).mul(out));
      });
      return light;
    })();
}

/**
 * What the room looks like from its middle, blurred for every roughness. The capture runs on the lit scene
 * itself, so day, night and any level between them reflect what is really there.
 */
export class RoomReflections {
  private readonly generator: PMREMGenerator;
  private target: CubeRenderTarget | null = null;
  private mixAtCapture = -1;
  /** The same kind of target that a capture draws into. */
  private readonly like = new CubeRenderTarget(4, { type: HalfFloatType, colorSpace: LinearSRGBColorSpace });
  private readonly eye = new PerspectiveCamera();

  constructor(
    private readonly renderer: WebGPURenderer,
    private readonly scene: Scene,
    private readonly size: number,
    private readonly outdoors: Outdoors,
  ) {
    this.generator = new PMREMGenerator(renderer);
    // An empty capture gives every material a texture to compile against.
    this.target = this.generator.fromScene(new Scene(), 0, 0.1, 1, {
      size,
      position: CAPTURE_AT,
    }) as CubeRenderTarget;
  }

  /** Whether the night level moved enough since the last capture to see it. */
  wants(night: number): boolean {
    const settled = night === 0 || night === 1;
    const moved = Math.abs(night - this.mixAtCapture);
    return moved > 0 && (moved >= 0.12 || settled);
  }

  /** Gets a model ready for the next capture. */
  prepare(root: Object3D): Promise<void> {
    return compileInto(this.like, this.renderer, root, this.eye, this.scene);
  }

  capture(night: number): void {
    this.mixAtCapture = night;
    this.generator.fromScene(this.scene, 0, 0.02, 400, {
      size: this.size,
      position: CAPTURE_AT,
      renderTarget: this.target,
    });
  }

  /** The room changed: capture again at the next update. */
  stale(): void {
    this.mixAtCapture = -1;
  }

  /** Radiance along a world direction, corrected for where the surface stands in the room. */
  readonly sample = (direction: V3, rough: F): V3 =>
    Fn(() => {
      const seen = vec3(0).toVar();
      If(positionWorld.z.greaterThan(OUTDOORS_Z), () => {
        seen.assign(this.outdoors.sky(direction));
      }).Else(() => {
        seen.assign(this.inRoom(direction, rough));
      });
      return seen;
    })();

  private inRoom(direction: V3, rough: F): V3 {
    const safe = direction.add(vec3(1e-5));
    const far = max(vec3(...ROOM.max).sub(positionWorld).div(safe), vec3(...ROOM.min).sub(positionWorld).div(safe));
    const reach = max(min(far.x, min(far.y, far.z)), 0);
    const seen = positionWorld.add(direction.mul(reach)).sub(vec3(CAPTURE_AT));
    if (!this.target) throw new Error("RoomReflections: sampled after dispose");
    return vec3(pmremTexture(this.target.texture, seen, rough));
  }

  dispose(): void {
    this.target?.dispose();
    this.target = null;
    this.generator.dispose();
    this.like.dispose();
  }
}
