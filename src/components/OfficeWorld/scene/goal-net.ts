import { BufferGeometry, DoubleSide, Float32BufferAttribute, MathUtils, Vector3 } from "three";
import { Mesh, type Node } from "three/webgpu";
import {
  abs,
  attribute,
  exp,
  Fn,
  fract,
  fwidth,
  min,
  mix,
  positionLocal,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
} from "three/tsl";
import { GOAL, NET_PROFILE } from "../sim/goal.ts";
import type { Levels } from "../render/levels";
import type { ProbeLitSurface, Surfaces } from "../render/surfaces";

/** Size of one mesh of the net and thickness of its cord, metres. */
const CELL = 0.034;
const CORD = 0.0019;
const STEP = 0.03;
/** The net is tied to the bars: it swings freely only this far away from them, metres. */
const TIED = 0.09;
/** The net stays this far in front of the wall, and of the skirting board below, metres. */
const OFF_WALL = 0.004;
const OFF_SKIRTING = 0.019;
const SKIRTING = 0.085;

/** The net as finely split sheets with UVs in metres: the top, the back that hangs from the wall, and both sides. */
function netGeometry(): BufferGeometry {
  const position: number[] = [];
  const uvs: number[] = [];
  const slack: number[] = [];
  const index: number[] = [];
  const x0 = GOAL.x - GOAL.width / 2;

  /** `at` gives a point, its UV in metres and how far it is from the nearest bar. */
  const sheet = (
    rows: number,
    columns: number,
    at: (r: number, c: number) => [Vector3, number, number, number],
  ): void => {
    const base = position.length / 3;
    for (let r = 0; r <= rows; r++)
      for (let c = 0; c <= columns; c++) {
        const [p, u, v, far] = at(r / rows, c / columns);
        position.push(p.x, p.y, p.z);
        uvs.push(u, v);
        slack.push(MathUtils.smoothstep(far, 0, TIED));
      }
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < columns; c++) {
        const i = base + r * (columns + 1) + c;
        index.push(i, i + 1, i + columns + 1, i + 1, i + columns + 2, i + columns + 1);
      }
  };

  const lengths = NET_PROFILE.slice(1).map(([z, y], i) => Math.hypot(z - NET_PROFILE[i][0], y - NET_PROFILE[i][1]));
  const [top] = lengths;
  const whole = lengths.reduce((sum, length) => sum + length, 0);
  let down = 0;
  for (const [i, length] of lengths.entries()) {
    const [za, ya] = NET_PROFILE[i];
    const [zb, yb] = NET_PROFILE[i + 1];
    const start = down;
    sheet(Math.ceil(length / STEP), Math.ceil(GOAL.width / STEP), (r, c) => {
      const along = start + length * r;
      const across = GOAL.width * c;
      return [
        new Vector3(x0 + across, ya + (yb - ya) * r, za + (zb - za) * r),
        across,
        along,
        Math.min(across, GOAL.width - across, along, Math.abs(along - top), whole - along),
      ];
    });
    down += length;
  }
  /** The hanging edge at the back, by height: 0 on the floor, 1 where it hangs on the wall. */
  const back = NET_PROFILE.slice(1).reverse();
  const hanging = (share: number): readonly [number, number] => {
    const y = MathUtils.lerp(back[0][1], back[back.length - 1][1], share);
    const i = Math.max(
      1,
      back.findIndex(([, high]) => high >= y - 1e-6),
    );
    return [MathUtils.mapLinear(y, back[i - 1][1], back[i][1], back[i - 1][0], back[i][0]), y];
  };
  for (const x of [x0, x0 + GOAL.width]) {
    sheet(16, 14, (r, c) => {
      const [zb, yb] = hanging(1 - r);
      const y = MathUtils.lerp(NET_PROFILE[0][1] * (1 - r), yb, c);
      const z = MathUtils.lerp(GOAL.mouthZ, zb, c);
      return [new Vector3(x, y, z), z, y, Math.min(z - GOAL.mouthZ, zb - z, y, NET_PROFILE[0][1] * r)];
    });
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(position, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  g.setAttribute("slack", new Float32BufferAttribute(slack, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The goal's net: cords drawn in the shader, and a bulge that swings out where the ball hits. */
export class GoalNet {
  readonly mesh: Mesh;
  private readonly material: ProbeLitSurface;
  private readonly hitAt = uniform(new Vector3());
  private readonly push = uniform(new Vector3());

  constructor(surfaces: Surfaces, levels: Levels) {
    const m = surfaces.live();
    m.name = "GoalNet";
    m.color.setRGB(0.82, 0.84, 0.83);
    m.roughness = 0.8;
    m.side = DoubleSide;
    m.alphaTest = 0.35;
    m.alphaToCoverage = true;
    m.opacityNode = Fn(() => {
      // Diagonal cords: a diamond net hangs like a real one.
      const p = uv();
      const q = vec2(p.x.add(p.y), p.x.sub(p.y)).div(CELL * Math.SQRT2);
      const line = abs(fract(q).sub(0.5));
      const wide = fwidth(q).mul(0.7);
      const half = CORD / CELL / 2;
      const cord = (d: Node<"float">, soft: Node<"float">): Node<"float"> =>
        smoothstep(soft.add(half), soft.mul(-0.2).add(half * 0.6), d);
      return cord(line.x, wide.x).max(cord(line.y, wide.y)).toFloat();
    })();
    // The shadow map is too coarse for the soft edges above: there the cords are plain lines, a little thicker.
    m.maskShadowNode = Fn(() => {
      const p = uv();
      const q = vec2(p.x.add(p.y), p.x.sub(p.y)).div(CELL * Math.SQRT2);
      const line = abs(fract(q).sub(0.5));
      return line.x.min(line.y).lessThan(CORD / CELL);
    })();
    m.emissiveNode = levels.strips.mul(levels.goal.max(levels.party)).mul(0.7);
    m.positionNode = Fn(() => {
      const near = exp(positionLocal.sub(this.hitAt).length().mul(-9));
      const wave = sin(positionLocal.x.add(positionLocal.y).mul(23).add(levels.time.mul(1.3))).mul(0.0012);
      const swung = positionLocal
        .add(
          this.push
            .mul(near)
            .add(vec3(0, 0, wave))
            .mul(attribute<"float">("slack", "float")),
        )
        .toVar();
      const wall = mix(-OFF_SKIRTING, -OFF_WALL, smoothstep(SKIRTING, SKIRTING + 0.03, swung.y));
      return vec3(swung.xy, min(swung.z, wall));
    })();
    this.material = m;
    this.mesh = new Mesh(netGeometry(), m);
    this.mesh.name = "GoalNet";
    this.mesh.castShadow = true;
  }

  private speed = new Vector3();

  /** Called while the ball touches the net: it is dragged along with the ball. */
  hit(at: Vector3, velocity: Vector3): void {
    this.hitAt.value.copy(at);
    this.speed.addScaledVector(velocity, 0.55).clampLength(0, 1.6);
  }

  update(delta: number): void {
    // A damped spring back to rest.
    const dt = Math.min(delta, 0.03);
    this.speed.addScaledVector(this.push.value, -190 * dt).multiplyScalar(Math.exp(-6.5 * dt));
    this.push.value.addScaledVector(this.speed, dt).clampLength(0, 0.11);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
