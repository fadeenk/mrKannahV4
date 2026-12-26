import { Color, LatheGeometry, MathUtils, Mesh, Vector2 } from "three";
import type { Node } from "three/webgpu";
import { abs, atan, float, mix, positionLocal, sin, smoothstep, step, uniform, vec3 } from "three/tsl";
import { OutdoorSurface } from "../../outside/balcony-light";
import type { WorldContext } from "../../scene/feature";
import { SHOW_BUTTON } from "./show-button-place.ts";

type F = Node<"float">;

const mm = (...points: [number, number][]): Vector2[] => points.map(([r, y]) => new Vector2(r / 1000, y / 1000));
/** Half a cut through it, from the rail up and inward: the foot, the barrel, the ring of light, the gap and the head. */
const CUT = mm(
  [26.5, 0], [26.5, 2.4], [26, 3], [23.4, 3.6], [22.6, 4.4], [22.4, 11.6], [21.9, 12.6], [20.9, 13],
  [20.6, 13], [19.9, 13.9], [18.6, 14.3], [17.3, 13.9], [16.6, 13],
  [16.5, 12.4], [16, 10], [15.6, 10],
  [15.5, 12], [15.3, 16.2], [14.6, 17.4], [12.6, 18.5], [9.4, 19.6], [5.4, 20.5], [2, 20.9], [0, 21],
);
/** The glass ring and the head lie between these radii, metres. */
const RING = { from: 0.0165, to: 0.0207 } as const;
const HEAD = 0.01605;
/** The head goes down this far, metres, and how fast it moves, 1/s. */
const TRAVEL = 0.0034;
const DOWN = 34;
const UP = 9;
/** Light of the ring: waiting, and while the fountains play. By day an eye needs more to see that it burns. */
const WAITS = 0.32;
const DAYLIGHT = 1.8;
/** How fast it comes on and goes off, 1/s. */
const LIGHTS = 5;

/** The brass button on the rail. Its ring of glass is dim while it waits, and bright while the fountains play. */
export class ShowButton {
  readonly mesh: Mesh<LatheGeometry, OutdoorSurface>;
  private readonly down = uniform(0);
  private readonly lit = uniform(WAITS);
  private pressed = 0;

  constructor({ levels }: WorldContext) {
    const m = new OutdoorSurface(levels, undefined, "show-button");
    m.name = "ShowButton";
    const r = positionLocal.xz.length().toVar();
    const isHead = step(r, HEAD) as F;
    const glass = step(RING.from, r).mul(step(r, RING.to)).mul(step(0.0125, positionLocal.y)) as F;
    // Fine turning marks round the head, as a lathe leaves them.
    const marks = sin(r.mul(9000)).mul(0.035).mul(isHead);
    const brass = vec3(0.79, 0.55, 0.24).mul(marks.add(1));
    const worn = smoothstep(0.35, 1, sin(atan(positionLocal.z, positionLocal.x).mul(3)).mul(0.5).add(0.5)).mul(0.07);
    m.colorNode = mix(brass, vec3(0.32, 0.2, 0.08), glass);
    m.roughnessNode = mix(float(0.27).add(worn).add(abs(marks)), float(0.14), glass);
    m.metalnessNode = glass.oneMinus();
    m.color = new Color(1, 1, 1);
    const day = mix(float(DAYLIGHT), float(1), levels.night);
    m.emissiveNode = vec3(2.6, 1.02, 0.22).mul(glass).mul(this.lit).mul(day);
    m.positionNode = positionLocal.sub(vec3(0, 1, 0).mul(isHead.mul(this.down)));
    this.mesh = new Mesh(new LatheGeometry(CUT, 64), m);
    this.mesh.name = "ShowButton";
    this.mesh.position.set(...SHOW_BUTTON.foot);
  }

  press(): void {
    this.pressed = 0.16;
  }

  update(dt: number, plays: boolean, calm: boolean): void {
    this.pressed -= dt;
    const to = this.pressed > 0 ? TRAVEL : 0;
    this.down.value = MathUtils.damp(this.down.value, to, to > 0 ? DOWN : UP, dt);
    this.lit.value = calm ? (plays ? 1 : WAITS) : MathUtils.damp(this.lit.value, plays ? 1 : WAITS, LIGHTS, dt);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
