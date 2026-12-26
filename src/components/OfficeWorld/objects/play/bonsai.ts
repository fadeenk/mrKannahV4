import { AdditiveBlending, MathUtils, Mesh, PlaneGeometry, Quaternion, Vector3, type Object3D } from "three";
import { MeshBasicNodeMaterial } from "three/webgpu";
import { abs, exp, Fn, smoothstep, uniform, uv } from "three/tsl";
import type { Frame, WorldContext } from "../../scene/feature";
import { bonsaiMiddle, bonsaiParts } from "../../scene/leaves";
import { free, hinge, type Thing } from "./nodes";

/** The slow turn at rest, rad/s, and the push that using it gives. */
const IDLE_TURN = 0.22;
const PUSH = 5.2;
const FULL = 7;
/** How the turn runs out again, 1/s. */
const RUN_OUT = 0.55;
const BOB = 0.008;
const BOB_SPEED = 1.35;
/** The drone's air reaches this far, metres, and leans the tree this much, radians. */
const WIND_REACH = 0.75;
const LEAN = 0.13;
/** Top of the plinth, and its half width (layout.py BONSAI_BASE). */
const PLINTH = 0.7487;
const PLINTH_RADIUS = 0.14;

const away = new Vector3();
const axis = new Vector3();
const lean = new Quaternion();
const spin = new Quaternion();
const UP = new Vector3(0, 1, 0);

/** The bonsai that floats over its plinth and turns. The drone's air leans it over and shakes its leaves. */
export class Bonsai implements Thing {
  private readonly tree: Object3D;
  private readonly ring: Mesh;
  private readonly glow = uniform(0);
  private readonly rest = new Vector3();
  private readonly tip = new Vector3();
  private readonly tipSpeed = new Vector3();
  private speed = IDLE_TURN;
  private angle = 0;
  private phase = 0;
  private lift = 0;

  constructor(private readonly world: WorldContext) {
    const { room, scene, levels } = world;
    const parts = bonsaiParts(room);
    if (parts.length === 0) throw new Error("The room has no bonsai");
    this.rest.copy(bonsaiMiddle(parts));
    this.tree = hinge(room, this.rest, new Quaternion(), parts);

    const m = new MeshBasicNodeMaterial();
    m.name = "BonsaiField";
    m.transparent = true;
    m.blending = AdditiveBlending;
    m.depthWrite = false;
    m.colorNode = Fn(() => {
      const r = uv().sub(0.5).length().mul(2).toVar();
      const line = exp(abs(r.sub(0.84)).mul(-46));
      const spill = smoothstep(1, 0.1, r).mul(0.16);
      return levels.mint.mul(line.add(spill)).mul(this.glow);
    })();
    this.ring = new Mesh(new PlaneGeometry(PLINTH_RADIUS * 2, PLINTH_RADIUS * 2).rotateX(-Math.PI / 2), m);
    this.ring.name = "BonsaiField";
    this.ring.position.set(this.rest.x, PLINTH, this.rest.z);
    this.ring.renderOrder = 4;
    scene.add(this.ring);
  }

  use(): void {
    this.speed = Math.min(FULL, this.speed + PUSH);
  }

  update({ dt, time, night, calm }: Frame): void {
    const { tree, rest, tip, tipSpeed } = this;
    const { leafWind, leafFlow } = this.world.levels;
    if (calm) {
      this.speed = IDLE_TURN;
      leafWind.value = 0;
      this.glow.value = night * 0.5;
      tree.position.copy(rest);
      tree.quaternion.setFromAxisAngle(UP, this.angle);
      return;
    }
    const extra = (this.speed - IDLE_TURN) / FULL;
    away.subVectors(rest, this.world.drone.position);
    const height = Math.abs(away.y + 0.105);
    away.y = 0;
    const near = 1 - MathUtils.smoothstep(Math.hypot(away.length(), height * 1.2), 0.22, WIND_REACH);

    // A damped spring: the tree swings a little before it stands straight again.
    away.normalize().multiplyScalar(near * LEAN * (0.8 + 0.2 * Math.sin(time * 7.3)));
    tipSpeed.addScaledVector(axis.subVectors(away, tip), 46 * dt).multiplyScalar(Math.exp(-4.2 * dt));
    tip.addScaledVector(tipSpeed, dt);

    this.speed = MathUtils.damp(this.speed, IDLE_TURN + near * 0.5, RUN_OUT, dt);
    this.angle = (this.angle + this.speed * dt) % (Math.PI * 2);
    this.phase += dt * BOB_SPEED;
    this.lift = MathUtils.damp(this.lift, Math.min(1, extra * 1.5) * 0.035 + near * 0.008, 3, dt);
    tree.position.copy(rest);
    tree.position.y += Math.sin(this.phase) * BOB + this.lift;
    axis.set(tip.z, 0, -tip.x);
    const angle = axis.length();
    lean.setFromAxisAngle(angle > 1e-5 ? axis.divideScalar(angle) : UP, angle > 1e-5 ? angle : 0);
    tree.quaternion.copy(lean).multiply(spin.setFromAxisAngle(UP, this.angle));

    const wind = Math.max(near, Math.min(1, extra * 1.6));
    leafWind.value = MathUtils.damp(leafWind.value, wind, 4, dt);
    leafFlow.value += dt * (1 + leafWind.value * 5);
    this.glow.value = MathUtils.damp(this.glow.value, night * 0.5 + near * 0.6 + Math.min(1, extra * 1.6) * 1.7, 4, dt);
  }

  dispose(): void {
    free(this.ring);
  }
}
