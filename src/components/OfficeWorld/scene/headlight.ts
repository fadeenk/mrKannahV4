import { MathUtils, SpotLight, Vector3 } from "three";
import { LAMP_COLOR, LAMP_INNER, LAMP_OUTER, type Levels } from "../render/levels";
import type { Ball } from "../sim/ball.ts";
import { viewDirection, type Drone } from "../sim/drone.ts";
import type { Solids } from "../sim/solids.ts";
import type { DroneView } from "./drone-view";

/** Lamp strength in candela at full effort. */
const CANDELA = 2.8;
/** Closer than about this, in metres, the lamp turns itself down, so it does not burn out what it lights. */
const NEAR = 0.8;
/** Rays around the lamp's own, as tangents of the angle: a wall beside the beam is lit from just as close. */
const FEELERS = [
  [0.42, 0],
  [-0.42, 0],
  [0, 0.42],
  [0, -0.42],
] as const;
const REACH = 5;
/** The layer of what only this lamp's shadow map sees. */
export const SHADOW_LAYER = 1;
/** How fast the lamp follows its switch, 1/s. */
const SWITCH = 16;
/** Share of the light while a panel is open: a page held up to the drone is closer than any wall it measures. */
const READING = 0.3;

const at = new Vector3();
const aim = new Vector3();
const side = new Vector3();
const up = new Vector3();
const feeler = new Vector3();
const UP = new Vector3(0, 1, 0);

/** The lamp in the drone's nose: a spot light, its beam in the air, and the light its patch sends back. */
export class Headlight {
  readonly lamp: SpotLight;
  /** The visitor's switch. */
  on = true;
  /** An object's panel is open. */
  reads = false;
  /** Its shadows are drawn in every frame, or in every second one. */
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
    // An unlit lamp stays in the scene, because removing a light compiles every material again. Its shadows can rest.
    if (lamp.castShadow) lamp.shadow.autoUpdate = levels.lampOn.value > 0 && ++this.frames % this.shadowEvery === 0;
    // By day the sun wins over the lamp.
    lamp.intensity =
      CANDELA * levels.lampOn.value * this.dimmed * (0.8 + 0.2 * drone.effort) * MathUtils.lerp(0.5, 1, night);
    levels.lampPosition.value.copy(at);
    levels.lampDirection.value.copy(aim);
    levels.lampPower.value = lamp.intensity / Math.PI;

    // The lit patch sends light back into the room: one more light where the beam lands.
    levels.bounce.value.copy(at).addScaledVector(aim, Math.max(0.02, wall - 0.03));
    levels.bounceNormal.value.copy(aim).negate();
    const flux = (lamp.intensity * (1 - Math.cos(LAMP_OUTER * 0.72)) * 2) / Math.PI;
    levels.bounceLight.value.set(...LAMP_COLOR).multiplyScalar(flux * 0.34 * (wall < REACH ? 1 : 0));
  }
}
