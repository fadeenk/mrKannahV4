import { MathUtils, SpotLight, Vector3 } from "three";
import { LAMP_COLOR, LAMP_INNER, LAMP_OUTER, type Levels } from "../render/levels";
import type { Ball } from "../sim/ball.ts";
import { viewDirection, type Drone } from "../sim/drone.ts";
import type { Solids } from "../sim/solids.ts";
import type { DroneView } from "./drone-view";

const CANDELA = 2.8;
const NEAR = 0.8;
const FEELERS = [
  [0.42, 0],
  [-0.42, 0],
  [0, 0.42],
  [0, -0.42],
] as const;
const REACH = 5;
export const SHADOW_LAYER = 1;
const SWITCH = 16;
const READING = 0.3;

const at = new Vector3();
const aim = new Vector3();
const side = new Vector3();
const up = new Vector3();
const feeler = new Vector3();
const UP = new Vector3(0, 1, 0);

export class Headlight {
  readonly lamp: SpotLight;
  on = true;
  reads = false;
  shadowEvery = 1;
  private frames = 0;
  private dimmed = 1;

  constructor(
    private readonly levels: Levels,
    shadowSize: number,
  ) {
    this.lamp = new SpotLight(undefined, 0, 6, LAMP_OUTER, 1 - LAMP_INNER / LAMP_OUTER, 2);
    this.lamp.color.setRGB(...LAMP_COLOR);
    this.lamp.castShadow = shadowSize > 0;
    const { shadow } = this.lamp;
    shadow.mapSize.set(shadowSize, shadowSize);
    shadow.camera.layers.enable(SHADOW_LAYER);
    shadow.camera.near = 0.02;
    shadow.camera.far = 6;
    shadow.bias = -0.0008;
    shadow.normalBias = 0.003;
    shadow.radius = 2.5;
  }

  update(view: DroneView, drone: Drone, ball: Ball, solids: Solids, night: number, dt: number): void {
    const { levels, lamp } = this;
    view.lampPosition(at);
    viewDirection(drone, aim);
    at.addScaledVector(aim, 0.012);
    lamp.position.copy(at);
    lamp.target.position.copy(at).add(aim);
    lamp.target.updateMatrixWorld();
    lamp.updateMatrixWorld();

    const wall = solids.cast(at, aim, REACH);
    side.crossVectors(aim, UP).normalize();
    up.crossVectors(side, aim);
    let nearest = wall;
    for (const [across, along] of FEELERS) {
      feeler.copy(aim).addScaledVector(side, across).addScaledVector(up, along).normalize();
      nearest = Math.min(nearest, solids.cast(at, feeler, REACH) * 1.5);
    }
    const lit = Math.min(nearest, Math.max(0.03, at.distanceTo(ball.position) - ball.radius));
    const share = (lit ** 2 / (lit ** 2 + NEAR ** 2)) * (this.reads ? READING : 1);
    this.dimmed = MathUtils.damp(this.dimmed, share, 9, dt);
    const glow = MathUtils.damp(levels.lampOn.value, this.on ? 1 : 0, SWITCH, dt);
    levels.lampOn.value = Math.abs(glow - (this.on ? 1 : 0)) < 0.004 ? (this.on ? 1 : 0) : glow;
    if (lamp.castShadow) lamp.shadow.autoUpdate = levels.lampOn.value > 0 && ++this.frames % this.shadowEvery === 0;
    lamp.intensity =
      CANDELA * levels.lampOn.value * this.dimmed * (0.8 + 0.2 * drone.effort) * MathUtils.lerp(0.5, 1, night);
    levels.lampPosition.value.copy(at);
    levels.lampDirection.value.copy(aim);
    levels.lampPower.value = lamp.intensity / Math.PI;

    levels.bounce.value.copy(at).addScaledVector(aim, Math.max(0.02, wall - 0.03));
    levels.bounceNormal.value.copy(aim).negate();
    const flux = (lamp.intensity * (1 - Math.cos(LAMP_OUTER * 0.72)) * 2) / Math.PI;
    levels.bounceLight.value.set(...LAMP_COLOR).multiplyScalar(flux * 0.34 * (wall < REACH ? 1 : 0));
  }
}
