import {
  BackSide,
  BoxGeometry,
  Color,
  CustomBlending,
  Group,
  Mesh,
  OneFactor,
  SrcAlphaFactor,
  TorusGeometry,
  Vector3,
  ZeroFactor,
} from "three";
import { MeshBasicNodeMaterial, type Node } from "three/webgpu";
import { attribute, clamp, dot, exp, float, Fn, fract, max, min, mix, positionWorld, smoothstep, step, uniform, uv, vec3, vec4 } from "three/tsl";
import type { WorldContext } from "../../scene/feature";
import { PLATE } from "./landing-flight.ts";

type V3 = Node<"vec3">;
type F = Node<"float">;

const RADIUS = 0.1035;
const THICK = 0.0032;
const BAY = { min: new Vector3(2.728, 0.888, -2.904), max: new Vector3(3.19, 1.222, -2.641) } as const;
const SKIN = 0.0008;
const LAMPS = 14;
const SOFT = 0.0016;
const BURNS = { night: 2.7, day: 5 } as const;
const THROWS = { night: 0.05, day: 0.05 } as const;
const ON_WOOD = 0.13;
const ON_PANEL = 0.055;
const BRIGHTER = { night: 0.45, day: 0.12 } as const;
const MOST = 2.4;

export class PadRing {
  readonly root = new Group();
  readonly fill = uniform(0);
  readonly power = uniform(0);
  private readonly bay: Mesh;

  constructor(private readonly world: WorldContext) {
    this.root.name = "Landing pad light";
    this.bay = this.lightOnBay();
    this.root.add(this.tube(), this.bay);
  }

  private tube(): Mesh {
    const { levels, surfaces } = this.world;
    const m = surfaces.live();
    m.name = "PadTube";
    m.color = new Color(0.42, 0.45, 0.44);
    m.roughness = 0.28;
    const along = fract(float(0.25).sub(uv().x)).toVar();
    const lit = smoothstep(this.fill.mul(1.02).sub(0.02), this.fill.mul(1.02), along).oneMinus();
    const head = exp(min(along.sub(this.fill).mul(34).pow2(), 40).negate()).mul(this.fill.oneMinus());
    const burns = mix(float(BURNS.day), float(BURNS.night), levels.night);
    m.emissiveNode = levels.mint.mul(lit.add(head.mul(1.6))).mul(burns).mul(this.power);
    const tube = new Mesh(new TorusGeometry(RADIUS, THICK, 8, 96).rotateX(-Math.PI / 2).scale(1, 0.6, 1), m);
    tube.position.copy(PLATE);
    tube.position.y += 0.0004;
    return tube;
  }

  private lightOnBay(): Mesh {
    const { levels } = this.world;
    const m = new MeshBasicNodeMaterial();
    m.name = "PadLightOnBay";
    m.side = BackSide;
    m.transparent = true;
    m.depthWrite = false;
    m.blending = CustomBlending;
    m.blendSrc = OneFactor;
    m.blendDst = SrcAlphaFactor;
    m.blendSrcAlpha = ZeroFactor;
    m.blendDstAlpha = OneFactor;
    m.fragmentNode = Fn(() => {
      const facing = attribute<"vec3">("normal", "vec3").negate() as V3;
      const sum = float(0).toVar();
      for (let i = 0; i < LAMPS; i++) {
        const turn = Math.PI * (0.5 - (2 * (i + 0.5)) / LAMPS);
        const lamp = vec3(PLATE.x + Math.cos(turn) * RADIUS, PLATE.y + 0.004, PLATE.z - Math.sin(turn) * RADIUS);
        const to = lamp.sub(positionWorld).toVar();
        const d2 = max(dot(to, to), 1e-6).toVar();
        const way = to.div(d2.sqrt()).toVar();
        const on = clamp(this.fill.mul(LAMPS).sub(i), 0, 1);
        const sent = clamp(way.y.negate().mul(0.35).add(0.5), 0, 1);
        sum.addAssign(max(dot(facing, way), 0).mul(sent).mul(on).div(d2.add(SOFT)));
      }
      const throws = mix(float(THROWS.day), float(THROWS.night), levels.night) as F;
      const light = min(sum.mul(throws).mul(this.power).div(LAMPS), MOST);
      const taken = mix(float(ON_WOOD), float(ON_PANEL), step(0.5, facing.z));
      const brighter = mix(float(BRIGHTER.day), float(BRIGHTER.night), levels.night);
      return vec4(levels.mint.mul(light.mul(taken)), light.mul(brighter).add(1));
    })();
    const size = new Vector3().subVectors(BAY.max, BAY.min).subScalar(2 * SKIN);
    const box = new BoxGeometry(size.x, size.y, size.z);
    const [front] = box.groups.filter((group) => group.materialIndex === 4);
    const index = Array.from(box.index?.array ?? []);
    index.splice(front.start, front.count);
    box.setIndex(index).clearGroups();
    const mesh = new Mesh(box, m);
    mesh.position.addVectors(BAY.min, BAY.max).multiplyScalar(0.5);
    mesh.renderOrder = 3;
    return mesh;
  }

  update(): void {
    this.bay.visible = this.power.value > 0.004 && this.fill.value > 0;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const mesh of this.root.children as Mesh[]) {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicNodeMaterial).dispose();
    }
  }
}
