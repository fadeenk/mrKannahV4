import { MathUtils, Vector3 } from "three";
import { uniform } from "three/tsl";
import type { Levels } from "../render/levels";
import type { Frame } from "../scene/feature";

function createWeather() {
  return {
    clock: uniform(0),
    rain: uniform(1),
    closed: uniform(1),
    wet: uniform(1),
    flash: uniform(0),
    flashAt: uniform(new Vector3(0.4, 0.2, 0.9).normalize()),
    indoors: uniform(1),
    lantern: uniform(1),
    tinyLamp: uniform(1),
    wish: { rain: null as number | null, lantern: null as boolean | null },
    calm: false,
    noLightning: false,
  };
}

export type Weather = ReturnType<typeof createWeather>;

const known = new WeakMap<Levels, Weather>();

export function weatherOf(levels: Levels): Weather {
  const weather = known.get(levels) ?? createWeather();
  known.set(levels, weather);
  return weather;
}

const SHOWER = 270;
const SOAK = 14;
const DRY = 60;
const DRY_FLOOR = 0.3;
const OPENS = 0.55;
const CLOSES = 1.1;
const FLASH_GAP = [26, 75] as const;
const FLASH_LASTS = 1.1;
const FLASH_APART = 1;
const FLAME_SPEED = 9;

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
    const t = clock - this.flashFrom;
    const pulse = (at: number, power: number): number => (t < at ? 0 : power * Math.exp((at - t) / 0.13));
    weather.flash.value = t < FLASH_LASTS ? Math.min(1, pulse(0, 0.55) + pulse(0.42, 1)) * night : 0;
  }
}
