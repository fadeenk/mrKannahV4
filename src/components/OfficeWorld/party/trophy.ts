import { BufferGeometry, Color, DoubleSide, Group, PlaneGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Mesh, MeshBasicNodeMaterial, type Node } from "three/webgpu";
import { mix, normalLocal, positionLocal, smoothstep, uv, vec3, vec4 } from "three/tsl";
import type { Levels } from "../render/levels";
import type { ProbeLitSurface, Surfaces } from "../render/surfaces";
import { SHADOW_LAYER } from "../scene/headlight";
import { mirrored, still, studio } from "../scene/skins/body";
import { TROPHY } from "./trophy-place.ts";
import { trophyShape } from "./trophy-shape.ts";

type F = Node<"float">;

/** Polished gold and the stone of the base, linear. */
const GOLD = [1, 0.71, 0.27] as const;
const STONE = [0.012, 0.0125, 0.014] as const;
/** The shadow under it: half its size, metres, and how dark it is at the foot. */
const SHADOW = { half: 0.14, dark: 0.85, over: 0.0012 } as const;
/** Seconds in which it comes up from the floor. */
const RISES = 0.8;

/** Grows past its size and settles: 0 at 0, 1 from 1 on. */
function grown(t: number): number {
  if (t >= 1) return 1;
  const back = 1.9;
  return 1 + (back + 1) * (t - 1) ** 3 + back * (t - 1) ** 2;
}

/** The gold trophy beside the goal. It is hidden until `appear`. */
export class Trophy {
  readonly root = new Group();
  private readonly figure = new Group();
  private readonly shadow: Mesh;
  private readonly things: { dispose: () => void }[] = [];
  /** Seconds since it appeared; below 0 it is not there. */
  private since = -1;

  constructor(surfaces: Surfaces, levels: Levels) {
    this.root.name = "Trophy";
    this.root.position.set(TROPHY.x, 0, TROPHY.z);
    const { gold, dark } = trophyShape();
    const metal = this.metal(surfaces, levels);
    const stone = surfaces.live();
    stone.name = "TrophyBase";
    stone.color = new Color().setRGB(...STONE);
    stone.roughness = 0.16;
    for (const [geometry, material] of [[gold, metal], [dark, stone]] as const) {
      const mesh = new Mesh(geometry, material);
      mesh.name = material.name;
      mesh.receiveShadow = true;
      this.figure.add(mesh);
      this.things.push(geometry, material);
    }
    this.figure.add(this.caster([gold, dark]));

    const m = new MeshBasicNodeMaterial();
    m.name = "TrophyShadow";
    m.transparent = true;
    m.depthWrite = false;
    const away = uv().sub(0.5).length().mul(2);
    m.colorNode = vec4(0, 0, 0, smoothstep(1, 0.36, away).pow(1.6).mul(SHADOW.dark));
    const flat = new PlaneGeometry(SHADOW.half * 2, SHADOW.half * 2).rotateX(-Math.PI / 2);
    this.shadow = new Mesh(flat, m);
    this.shadow.name = "TrophyShadow";
    this.shadow.position.y = SHADOW.over;
    this.shadow.renderOrder = 1;
    this.things.push(flat, m);
    this.root.add(this.figure, this.shadow);
  }

  private metal(surfaces: Surfaces, levels: Levels): ProbeLitSurface {
    const m = surfaces.live();
    m.name = "TrophyGold";
    m.metalness = 1;
    m.roughness = 0.17;
    // The room's picture in the metal knows nothing of the trophy itself: less of it reaches the inside of the cup.
    const out = normalLocal.xz.dot(positionLocal.xz).div(positionLocal.xz.length().max(1e-4)) as unknown as F;
    const inside = smoothstep(0.1, -0.2, out).mul(smoothstep(0.17, 0.19, positionLocal.y));
    const depth = smoothstep(0.17, 0.4, positionLocal.y).mul(0.75).add(0.12);
    const foot = smoothstep(-0.01, 0.12, positionLocal.y).mul(0.35).add(0.65);
    const gold = vec3(...GOLD).mul(mix(foot, depth, inside)).toVar();
    m.colorNode = vec4(gold, 1);
    // Its corner is the darkest of the room at night: soft lamps in the metal alone draw its shape there.
    const to = mirrored().toVar();
    m.emissiveNode = gold.mul(studio(to)).mul(still(to).mul(0.6).add(0.4)).mul(levels.night.mul(0.42).add(0.05));
    return m;
  }

  /** Casts the lamp's shadow like the room does (room-model.ts), whose shader exists already. The gold would need its own. */
  private caster(shapes: BufferGeometry[]): Mesh {
    const plain = shapes.map((shape) => {
      const g = new BufferGeometry();
      g.setAttribute("position", shape.getAttribute("position"));
      return g.setIndex(shape.index);
    });
    const mesh = new Mesh(mergeGeometries(plain), new MeshBasicNodeMaterial({ side: DoubleSide }));
    mesh.name = "TrophyCaster";
    mesh.layers.set(SHADOW_LAYER);
    mesh.castShadow = true;
    this.things.push(mesh.geometry, mesh.material);
    return mesh;
  }

  get there(): boolean {
    return this.since >= 0;
  }

  appear(): void {
    if (!this.there) this.since = 0;
    this.root.visible = true;
  }

  update(dt: number, calm: boolean): void {
    if (!this.there || this.since > RISES) return;
    this.since = calm ? RISES + 1 : this.since + dt;
    const size = Math.max(0.01, grown(this.since / RISES));
    this.figure.scale.setScalar(size);
    this.shadow.scale.set(size, 1, size);
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const thing of this.things) thing.dispose();
  }
}
