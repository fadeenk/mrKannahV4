import { Color, MathUtils, Vector2, Vector3 } from "three";
import { uniform } from "three/tsl";
import { MINT_HEX, MONITOR_SPILL_LINEAR } from "@site/src/data/office-scene";
import { Hint } from "./hint";

export const LAMP_COLOR = [1, 0.66, 0.34] as const;

function linear(color: Color): Vector3 {
  return new Vector3(color.r, color.g, color.b);
}

export function createLevels(night = 1) {
  const exposure = uniform(1);
  return {
    night: uniform(night),
    led: uniform(night),
    monitor: uniform(night),
    dim: uniform(1),
    exposure,
    roomSeen: uniform(1),
    dayMax: uniform(1),
    nightMax: uniform(1),
    glowMax: uniform(1),
    time: uniform(0),
    seenFrom: uniform(new Vector2()),
    seenTo: uniform(new Vector2(1, 1)),
    mint: uniform(linear(new Color(MINT_HEX))),
    strips: uniform(linear(new Color(MINT_HEX))),
    house: uniform(1),
    spill: uniform(new Vector3(...MONITOR_SPILL_LINEAR)),

    lampPosition: uniform(new Vector3()),
    lampDirection: uniform(new Vector3(0, 0, -1)),
    lampColor: uniform(new Vector3(...LAMP_COLOR)),
    lampPower: uniform(0),
    lampOn: uniform(1),

    bounce: uniform(new Vector3()),
    bounceNormal: uniform(new Vector3(0, 1, 0)),
    bounceLight: uniform(new Vector3()),

    drone: uniform(new Vector3()),
    ball: uniform(new Vector3()),
    focusAt: uniform(new Vector3()),
    hint: new Hint(exposure),
    leafWind: uniform(0),
    leafFlow: uniform(0),
    goal: uniform(0),
    party: uniform(0),
    goalAt: uniform(new Vector3()),
  };
}

export type Levels = ReturnType<typeof createLevels>;

export const LAMP_OUTER = MathUtils.degToRad(31);
export const LAMP_INNER = MathUtils.degToRad(12);
export const BEAM_OUTER = MathUtils.degToRad(11);
export const BEAM_INNER = MathUtils.degToRad(6);
