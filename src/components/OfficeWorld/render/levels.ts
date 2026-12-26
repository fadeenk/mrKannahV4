import { Color, MathUtils, Vector2, Vector3 } from "three";
import { uniform } from "three/tsl";
import { MINT_HEX, MONITOR_SPILL_LINEAR } from "@site/src/data/office-scene";
import { Hint } from "./hint";

/** Warm white of the drone's lamp, linear. */
export const LAMP_COLOR = [1, 0.66, 0.34] as const;

/** Linear RGB as a plain vector: TSL types a colour uniform apart from vec3. */
function linear(color: Color): Vector3 {
  return new Vector3(color.r, color.g, color.b);
}

/** One set of uniforms that every material, the air and the dust read. The world writes them once per frame. */
export function createLevels() {
  const exposure = uniform(1);
  return {
    /** 0 day, 1 night. */
    night: uniform(1),
    led: uniform(1),
    monitor: uniform(1),
    /** Room light at night over the bake: a little lower, so the drone's lamp has something to do. */
    dim: uniform(1),
    exposure,
    /** How bright the room shows: less for a viewer outdoors by day, whose eyes are used to the sun. */
    roomSeen: uniform(1),
    /** Light that a full lightmap texel stands for, by kind (world.py encode_world). */
    dayMax: uniform(1),
    nightMax: uniform(1),
    glowMax: uniform(1),
    time: uniform(0),
    /** The part of the flat picture that shows (lens.ts), as places in a texture. What lies outside it is not drawn. The pipeline writes it. */
    seenFrom: uniform(new Vector2()),
    seenTo: uniform(new Vector2(1, 1)),
    mint: uniform(linear(new Color(MINT_HEX))),
    /** Colour of the light strips, of the light behind the monitor and of a goal: mint, and others while the party is on. The `party` feature writes it. */
    strips: uniform(linear(new Color(MINT_HEX))),
    /** Share of the room's baked light that shows: less between the flashes of the party. The `party` feature writes it. */
    house: uniform(1),
    spill: uniform(new Vector3(...MONITOR_SPILL_LINEAR)),

    /** The drone's lamp: a spot light, also marched through the air. */
    lampPosition: uniform(new Vector3()),
    lampDirection: uniform(new Vector3(0, 0, -1)),
    lampColor: uniform(new Vector3(...LAMP_COLOR)),
    lampPower: uniform(0),
    /** 1 with the lamp switched on, 0 with it off. */
    lampOn: uniform(1),

    /** The patch the lamp lights, as a second light: where, facing which way, and how much. */
    bounce: uniform(new Vector3()),
    bounceNormal: uniform(new Vector3(0, 1, 0)),
    bounceLight: uniform(new Vector3()),

    drone: uniform(new Vector3()),
    ball: uniform(new Vector3()),
    /** Where the thing is that the visitor means, and the light that shows it. The `use` feature writes them. */
    focusAt: uniform(new Vector3()),
    hint: new Hint(exposure),
    /** How hard the bonsai's leaves shiver, 0 to 1, and how far that has run. The bonsai writes them. */
    leafWind: uniform(0),
    leafFlow: uniform(0),
    /** Flash at the goal when one counts, 1 falling to 0. */
    goal: uniform(0),
    /** The same light on the beat of the party. The `party` feature writes it. */
    party: uniform(0),
    goalAt: uniform(new Vector3()),
  };
}

export type Levels = ReturnType<typeof createLevels>;

/** Half angles of the lamp's cone. */
export const LAMP_OUTER = MathUtils.degToRad(31);
export const LAMP_INNER = MathUtils.degToRad(12);
/** The part of the cone that shows in the air: narrower, with a sharper edge, so it reads as a beam from behind. */
export const BEAM_OUTER = MathUtils.degToRad(11);
export const BEAM_INNER = MathUtils.degToRad(6);
