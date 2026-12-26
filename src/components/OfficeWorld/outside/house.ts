import { DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace, type Object3D, type Texture } from "three";
import { Mesh, type MeshStandardNodeMaterial } from "three/webgpu";
import type { Levels } from "../render/levels";
import type { WorldContext } from "../scene/feature";
import { Collider } from "../sim/collider.ts";
import { houseMaterial, type HouseMaterial } from "./house-material";
import { HousePlan } from "./house-plan.ts";
import { openPicture } from "./house-shade";
import { HouseShadows } from "./house-shadows";
import { reachable } from "./reach.ts";

/** Stands in for a picture until the balcony part brings it. */
function blank(rgb: readonly [number, number, number], name: string): DataTexture {
  const t = new DataTexture(new Uint8Array([...rgb, 255]), 1, 1);
  t.name = name;
  t.wrapS = t.wrapT = RepeatWrapping;
  // The filters of the real picture: on WebGPU the sampler made for this one stays when the picture arrives.
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Milliseconds of a frame that the building of the house may take before it waits for the next one. */
const SLICE = 6;
/** Milliseconds that the shader of its shadows may take to compile, and how many of them one frame counts at most. */
const PATIENCE = 60_000;
const LONG_FRAME = 250;

/** What a step of the work asks for: go on when there is time left, or wait for the next frame. */
type Pause = "frame" | void;

type Around = Pick<WorldContext, "renderer" | "compile" | "solids"> & {
  /** Hears of the mesh when it is about to show. */
  onMesh: (mesh: Mesh) => void;
};

/**
 * The house around the balcony part, in one draw. Nobody sees it from the first view, so it grows after the first
 * picture, a little in each frame.
 */
export class House {
  readonly group = new Group();
  private readonly shadows = new HouseShadows();
  // Two pictures, because nodes that start with the same one share one slot for good.
  private readonly stand = { plaster: blank([222, 218, 210], "PlasterBlank"), stone: blank([196, 170, 134], "StoneBlank") };
  private work: Generator<Pause, void> | null;
  private frames = 0;
  private open: DataTexture | null = null;
  private made: HouseMaterial | null = null;
  private worn: { plaster?: Texture; stone?: Texture } = {};
  private remove: (() => void) | null = null;
  private gone = false;

  constructor(levels: Levels, clouds: Texture, around: Around) {
    this.group.name = "OurHouse";
    this.work = this.build(levels, clouds, around);
  }

  /** Once per frame. The first call comes before the first picture. */
  update(): void {
    if (this.frames++ === 0 || !this.work) return;
    const until = performance.now() + SLICE;
    try {
      do {
        const { done, value } = this.work.next();
        if (done) this.work = null;
        else if (value === "frame") return;
      } while (this.work && performance.now() < until);
    } catch (error) {
      this.stop(error);
    }
  }

  /** The balcony hangs on without the house. */
  private stop(error: unknown): void {
    if (this.gone) return;
    console.warn("[office-next] our house did not get up.", error);
    this.work = null;
    this.remove?.();
  }

  private *build(levels: Levels, clouds: Texture, { renderer, compile, solids, onMesh }: Around): Generator<Pause, void> {
    const plan = new HousePlan();
    yield* plan.steps();
    this.open = openPicture(plan.solids);
    yield;
    const hard = plan.hardFaces();
    yield;
    const touched = reachable(hard);
    yield;
    this.remove = solids.add(new Collider(touched, 0.52));
    yield;
    const mesh = new Mesh(plan.geometry());
    mesh.name = "House";
    mesh.receiveShadow = true;
    yield;
    this.made = houseMaterial(levels, { shade: this.shadows.picture, open: this.open }, clouds, this.stand);
    mesh.material = this.made.material;
    this.dress();
    // A hidden tab draws no frames, so nobody sees there that the shader is ready.
    for (let waited = 0, last = performance.now(); !this.shadows.draw(renderer, plan.solids); ) {
      if (waited > PATIENCE) throw new Error("its shadows did not compile");
      yield "frame";
      const now = performance.now();
      waited += Math.min(now - last, LONG_FRAME);
      last = now;
    }
    yield "frame";
    compile(mesh, "outdoors")
      .then(() => {
        if (this.gone) {
          mesh.geometry.dispose();
          return;
        }
        onMesh(mesh);
        this.group.add(mesh);
      })
      .catch((error: unknown) => this.stop(error));
  }

  /** Gives it the plaster and the stone of the balcony part. */
  wear(balcony: Object3D): void {
    balcony.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const { name, map } = o.material as MeshStandardNodeMaterial;
      if (name.startsWith("BalconyPlaster") && map) this.worn.plaster = map;
      if (name.startsWith("BalconyStone") && map) this.worn.stone = map;
    });
    this.dress();
  }

  private dress(): void {
    const { made, worn } = this;
    if (!made) return;
    if (worn.plaster) for (const node of made.plaster) node.value = worn.plaster;
    if (worn.stone) for (const node of made.stone) node.value = worn.stone;
  }

  dispose(): void {
    this.gone = true;
    this.work = null;
    this.remove?.();
    this.made?.material.dispose();
    this.shadows.dispose();
    this.open?.dispose();
    for (const t of Object.values(this.stand)) t.dispose();
  }
}
