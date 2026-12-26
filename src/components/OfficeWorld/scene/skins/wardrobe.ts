import { Group, MathUtils, Mesh, type Object3D } from "three";
import { float, max, mix, uniform, vec3 } from "three/tsl";
import { backendOf } from "../../render/renderer";
import type { ProbeLitSurface } from "../../render/surfaces";
import { coat, LIFT, recolor, spreading } from "../drone-coat";
import type { WorldContext } from "../feature";
import type { Closet } from "../first-coat.ts";
import { bodyOf, type MakeSkin, type V3 } from "./body";
import { SKINS, skinOf } from "./list.ts";
import { unlocked } from "./unlock.ts";

/** A moment at which every skin looks good: a visitor who asked for less motion sees this one. */
const START = 10;
/**
 * On WebGL2 the graphics driver works on a new shader for some seconds after it says that it is done, and a first draw
 * in that time stops the picture. The skin rests first: this many times as long as it took to compile, because a slow
 * or busy computer needs longer for both, and between these limits, milliseconds.
 */
const RESTS = 2.5;
const LEAST_REST = 3000;
const MOST_REST = 8000;
/** A new coat runs over the shell in this time, seconds. */
const SPREADS_IN = 0.7;
/** A dark skin burns at least this brightly at its edge while it runs over the shell. */
const LEAST_BURN = 0.09;

/** Each step of the work gets a frame of its own, so that the picture does not stop. */
const nextFrame = (): Promise<void> => new Promise((go) => requestAnimationFrame(() => setTimeout(go)));

/** Lets a skin run over the shell in place of the plain colour that is there. */
function running(m: ProbeLitSurface): ProbeLitSurface {
  const { done, burn } = spreading();
  const plain = vec3(coat.before);
  const color = m.colorNode ? (m.colorNode as V3) : vec3(m.color.r, m.color.g, m.color.b);
  m.colorNode = mix(plain, color, done);
  m.emissiveNode = mix(plain.mul(LIFT), (m.emissiveNode as V3 | null) ?? vec3(0), done).add(max(vec3(coat.now), vec3(LEAST_BURN)).mul(burn));
  return m;
}

/**
 * The rich skins of the drone. Each is a mesh of its own on the shell's geometry, and only one of them all shows:
 * the picture has no draw more, and a change needs no new shader once a skin is ready.
 */
export class Wardrobe implements Closet {
  private readonly clock = uniform(START);
  private readonly made = new Map<string, Promise<Mesh>>();
  private readonly here = new Map<string, Mesh>();
  /** The skin that the visitor asked for last, which may still be on its way. */
  private wanted: string | null = null;
  private worn: Mesh | null = null;
  /** The skin that is loading or compiling now. */
  private work: Promise<unknown> = Promise.resolve();
  /** The skins that got ready, or tried to, without a wish of the visitor. */
  private readonly offered = new Set<string>();
  private filling = false;
  private gone = false;
  private readonly shell: Mesh;

  constructor(
    private readonly world: Pick<WorldContext, "renderer" | "surfaces" | "levels" | "compile">,
    drone: Object3D,
  ) {
    const shell = drone.getObjectByName("BODY_DroneShell");
    if (!(shell instanceof Mesh)) throw new Error("drone.glb has no BODY_DroneShell mesh");
    this.shell = shell;
  }

  /**
   * What the drone wears in the first picture, which compiles it with the room. Under a skin the plain shell compiles
   * there as well: the hubs of the rotors have its material.
   */
  start(color: readonly [number, number, number], skin?: { id: string; make: MakeSkin }): void {
    if (skin) {
      const mesh = this.sew(skin.id, skin.make);
      this.shell.parent?.add(mesh);
      this.here.set(skin.id, mesh);
      this.made.set(skin.id, Promise.resolve(mesh));
      this.wanted = skin.id;
      this.show(mesh);
    }
    recolor(color, true);
  }

  /** Gets every skin that is open ready, one after the other, before the visitor picks one. Call it at any time. */
  async fill(): Promise<void> {
    if (this.filling) return;
    this.filling = true;
    for (const { id, by } of SKINS) {
      if (this.offered.has(id) || !unlocked[by].read()) continue;
      this.offered.add(id);
      await nextFrame();
      if (this.gone) return;
      // One that does not load now gets its next chance when the visitor picks it.
      this.ready(id).catch(() => undefined);
      await this.work;
    }
    this.filling = false;
  }

  /** Loads and compiles a skin that nobody sees yet, until it can show without a stop. */
  ready(id: string): Promise<Mesh> {
    const known = this.made.get(id);
    if (known) return known;
    const compiled = this.make(id);
    this.work = compiled.catch(() => undefined);
    const made = compiled.then(async ({ mesh, took }) => {
      const rest = MathUtils.clamp(took * RESTS, LEAST_REST, MOST_REST);
      if (backendOf(this.world.renderer) === "webgl2") await new Promise((go) => setTimeout(go, rest));
      this.here.set(id, mesh);
      return mesh;
    });
    this.made.set(id, made);
    // The next wish tries again.
    made.catch(() => this.made.delete(id));
    return made;
  }

  /** The skin, and the milliseconds that its shaders took. */
  private async make(id: string): Promise<{ mesh: Mesh; took: number }> {
    const skin = skinOf(id);
    if (!skin) throw new Error(`No skin "${id}"`);
    const { default: make } = await skin.load();
    await nextFrame();
    const mesh = this.sew(id, make);
    const aside = new Group().add(mesh);
    aside.updateMatrixWorld(true);
    await nextFrame();
    const from = performance.now();
    await this.world.compile(aside);
    const took = performance.now() - from;
    mesh.visible = false;
    if (!this.gone) this.shell.parent?.add(mesh);
    return { mesh, took };
  }

  /** The skin on the shape of the shell. */
  private sew(id: string, make: MakeSkin): Mesh {
    const { shell } = this;
    const { surfaces, levels } = this.world;
    const material = running(make({ surfaces, levels, body: bodyOf(shell), clock: float(this.clock) }));
    material.name = `Skin:${id}`;
    const mesh = new Mesh(shell.geometry, material);
    mesh.name = material.name;
    mesh.position.copy(shell.position);
    mesh.quaternion.copy(shell.quaternion);
    mesh.scale.copy(shell.scale);
    return mesh;
  }

  /**
   * Puts a skin on, or null for the plain shell. While a skin is on its way the plain shell shows. `changed` runs each
   * time that something else shows.
   */
  async wear(id: string | null, changed: () => void = () => undefined): Promise<void> {
    this.wanted = id;
    let next = id === null ? null : this.here.get(id);
    if (next === undefined && id !== null) {
      this.show(null);
      changed();
      next = await this.ready(id);
      if (this.wanted !== id || this.gone) return;
    }
    this.show(next ?? null);
    changed();
  }

  private show(next: Mesh | null): void {
    if (this.worn) this.worn.visible = false;
    this.worn = next;
    this.shell.visible = next === null;
    if (next) next.visible = true;
  }

  update(dt: number, calm: boolean): void {
    if (coat.spread.value < 1) coat.spread.value = Math.min(1, coat.spread.value + dt / SPREADS_IN);
    if (this.worn && !calm) this.clock.value += dt;
  }

  dispose(): void {
    this.gone = true;
    this.shell.visible = true;
    for (const made of this.made.values())
      made.then(
        (mesh) => {
          mesh.removeFromParent();
          (mesh.material as ProbeLitSurface).dispose();
        },
        () => undefined,
      );
    this.here.clear();
    this.made.clear();
  }
}
