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

function blank(rgb: readonly [number, number, number], name: string): DataTexture {
  const t = new DataTexture(new Uint8Array([...rgb, 255]), 1, 1);
  t.name = name;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

const SLICE = 6;
const PATIENCE = 60_000;
const LONG_FRAME = 250;

type Pause = "frame" | void;

type Around = Pick<WorldContext, "renderer" | "compile" | "solids"> & {
  onMesh: (mesh: Mesh) => void;
};

export class House {
  readonly group = new Group();
  private readonly shadows = new HouseShadows();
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
