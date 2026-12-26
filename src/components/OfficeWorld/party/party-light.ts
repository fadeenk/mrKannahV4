import { MathUtils } from "three";
import { MINT_HEX } from "../../../data/office-scene.ts";
import { PARTY_SECONDS } from "./party-time.ts";

type Rgb = readonly [number, number, number];

export type PartyLight = {
  house: number;
  strips: number;
  goal: number;
  color: Rgb;
  share: number;
};

export const BEAT = 0.5;
const UP = 0.16;
const LEFT = 0.05;
const COMES = 0.12;
const GOES = 1.3;
const CALM_CHANGE = 1.5;

const linear = (hex: string): Rgb =>
  [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as unknown as Rgb;
const MINT = linear(MINT_HEX);
const GOLD: Rgb = [1.6, 0.78, 0.12];
const COLORS: readonly Rgb[] = [GOLD, [1.35, 0.09, 0.72], [0.14, 0.55, 2.3], [MINT[0] * 1.6, MINT[1] * 1.6, MINT[2] * 1.6]];

const HOUSE = { day: [0.3, 0.46], night: [0.42, 1] } as const;
const STRIPS = { day: [1.4, 8], night: [0.5, 3.4] } as const;
const AT_GOAL = { day: [0.4, 2.6], night: [0.1, 1.15] } as const;
const CALM = { house: { day: 0.5, night: 0.85 }, strips: { day: 5, night: 2.2 }, goal: { day: 1.4, night: 0.6 } } as const;

function flash(at: number): number {
  if (at < UP) return MathUtils.lerp(LEFT, 1, MathUtils.smoothstep(at, 0, UP));
  return LEFT ** ((at - UP) / (1 - UP));
}

const between = ([low, high]: readonly [number, number], share: number): number => MathUtils.lerp(low, high, share);

export function partyLight(age: number, night: number, calm: boolean): PartyLight {
  const left = PARTY_SECONDS - age;
  const [comes, goes] = calm ? [CALM_CHANGE, CALM_CHANGE] : [COMES, GOES];
  const share = MathUtils.smoothstep(age, 0, comes) * MathUtils.smoothstep(left, 0, goes);
  const beat = Math.max(0, age) / BEAT;
  const lit = flash(beat % 1);
  const house = calm
    ? MathUtils.lerp(CALM.house.day, CALM.house.night, night)
    : MathUtils.lerp(between(HOUSE.day, lit), between(HOUSE.night, lit), night);
  const strips = calm
    ? MathUtils.lerp(CALM.strips.day, CALM.strips.night, night)
    : MathUtils.lerp(between(STRIPS.day, lit), between(STRIPS.night, lit), night);
  const goal = calm
    ? MathUtils.lerp(CALM.goal.day, CALM.goal.night, night)
    : MathUtils.lerp(between(AT_GOAL.day, lit), between(AT_GOAL.night, lit), night);
  const color = calm ? GOLD : COLORS[Math.floor(beat) % COLORS.length];
  return {
    house: MathUtils.lerp(1, house, share),
    strips: MathUtils.lerp(night, strips, share),
    goal: goal * share,
    color: MINT.map((v, i) => MathUtils.lerp(v, color[i], share)) as unknown as Rgb,
    share,
  };
}
