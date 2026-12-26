import { MathUtils, Vector3 } from "three";
import { uniform } from "three/tsl";
import type { Levels } from "../render/levels";
import type { Frame } from "../scene/feature";

/** What the sky does. Every material outside reads these; `WeatherClock` writes them once per frame. */
function createWeather() {
  return {
    /** Seconds that the weather and the traffic have run. It stands still for a visitor who asked for calm. */
    clock: uniform(0),
    /** How hard it rains at night, 0 to 1. By day it is dry: multiply by the night level. */
    rain: uniform(1),
    /** How far the clouds are closed: they open and close more slowly than the rain stops and starts. */
    closed: uniform(1),
    /** How wet the floor and the streets are: it follows the rain slowly. */
    wet: uniform(1),
    /** Lightning far away, 0 to 1, and the direction it comes from. */
    flash: uniform(0),
    flashAt: uniform(new Vector3(0.4, 0.2, 0.9).normalize()),
    /** 1 while the viewer is in the room, 0 outdoors: eyes used to a room see the day outside brighter. */
    indoors: uniform(1),
    /** The candle in the lantern on the balcony table: 1 burns, 0 is out. It follows `wish.lantern`. */
    lantern: uniform(1),
    /** The lamp beside the tiny door at the foot of the house wall: 1 is its usual light. */
    tinyLamp: uniform(1),
    /** What the visitor asked for: rain from 0 to 1, and the candle lit or not. Null leaves it to the weather and the hour. */
    wish: { rain: null as number | null, lantern: null as boolean | null },
    /** The visitor asked for less motion: the weather stands still. */
    calm: false,
    /** No lightning: the light of the party flashes, and both together would be too many flashes. */
    noLightning: false,
  };
}

export type Weather = ReturnType<typeof createWeather>;

const known = new WeakMap<Levels, Weather>();

/** The weather that belongs to a world. The window glass is made before the outside, so whoever asks first makes it. */
export function weatherOf(levels: Levels): Weather {
  const weather = known.get(levels) ?? createWeather();
  known.set(levels, weather);
  return weather;
}

/** Seconds from one shower to the next. */
const SHOWER = 270;
const SOAK = 14;
const DRY = 60;
const DRY_FLOOR = 0.3;
/** How fast the clouds open and close, 1/s. */
const OPENS = 0.55;
const CLOSES = 1.1;
/** Seconds between two flashes, and how long one lasts. */
const FLASH_GAP = [26, 75] as const;
const FLASH_LASTS = 1.1;
/** Seconds without lightning after the party. */
const FLASH_APART = 1;
/** How fast the candle's flame grows and dies, 1/s. */
const FLAME_SPEED = 9;

/** Rain at a moment of the weather's clock: it pours at the start of a visit, thins out and returns. */
function rainAt(clock: number): number {
  const wave = Math.sin((clock / SHOWER) * Math.PI * 2 + 1.1) + 0.3 * Math.sin((clock / 83) * Math.PI * 2);
  return MathUtils.smoothstep(wave, -0.55, 0.45);
}

export class WeatherClock {
  private last = 0;
  private nextFlash = 14;
  private flashFrom = -10;

  private readonly weather: Weather;

  constructor(weather: Weather) {
    this.weather = weather;
  }

  update({ time, night, calm }: Frame): void {
    const { weather } = this;
    const dt = Math.max(0, time - this.last);
    this.last = time;
    const burns = (weather.wish.lantern ?? night > 0.5) ? 1 : 0;
    const flame = MathUtils.damp(weather.lantern.value, burns, FLAME_SPEED, dt);
    weather.lantern.value = calm || Math.abs(flame - burns) < 0.003 ? burns : flame;
    weather.calm = calm;
    if (calm) {
      weather.flash.value = 0;
      // The weather that the visitor chose, or the one that was there, shows at once and stands still.
      const still = weather.wish.rain ?? Math.round(weather.closed.value);
      weather.rain.value = weather.closed.value = still;
      weather.wet.value = Math.max(DRY_FLOOR, still);
      return;
    }
    const clock = (weather.clock.value += dt);
    const { wish } = weather;
    const rain = MathUtils.damp(weather.rain.value, wish.rain ?? rainAt(clock), wish.rain === null ? 0.5 : 1.6, dt);
    weather.rain.value = rain;
    const { closed } = weather;
    closed.value = MathUtils.damp(closed.value, wish.rain ?? rain, rain > closed.value ? CLOSES : OPENS, dt);
    const soaked = Math.max(DRY_FLOOR, rain);
    weather.wet.value = MathUtils.damp(weather.wet.value, soaked, 1 / (soaked > weather.wet.value ? SOAK : DRY), dt);

    if (weather.noLightning) this.nextFlash = Math.max(this.nextFlash, clock + FLASH_APART);
    if (clock > this.nextFlash) {
      this.nextFlash = clock + MathUtils.lerp(...FLASH_GAP, Math.random());
      if (rain > 0.45 && night > 0.5) {
        this.flashFrom = clock;
        const side = MathUtils.lerp(-1, 1, Math.random());
        weather.flashAt.value.set(side, 0.12 + Math.random() * 0.16, 1).normalize();
      }
    }
    // Two soft pulses, so that nothing flickers fast.
    const t = clock - this.flashFrom;
    const pulse = (at: number, power: number): number => (t < at ? 0 : power * Math.exp((at - t) / 0.13));
    weather.flash.value = t < FLASH_LASTS ? Math.min(1, pulse(0, 0.55) + pulse(0.42, 1)) * night : 0;
  }
}
