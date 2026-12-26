import type { Texture } from "three";
import { MeshBasicNodeMaterial, type Node } from "three/webgpu";
import {
  abs,
  attribute,
  cameraPosition,
  clamp,
  cross,
  dFdx,
  dFdy,
  dot,
  exp,
  float,
  floor,
  Fn,
  fract,
  If,
  max,
  mix,
  positionWorld,
  sin,
  smoothstep,
  step,
  texture,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { dragonLightAt } from "../dragon/dragon-light";
import type { Levels } from "../render/levels";
import { KIND, ROOF_LAMPS, SEEDS } from "./block-writer.ts";
import { moonOn } from "./balcony-light";
import { airTo, cloudCap, dayGlow, floodLight, inRow, lightAround, ROW_SUN, streetGlow, SUNLIGHT, type CityShade } from "./city-light";
import { CITY_SUN } from "./city-map.ts";
import { STREET_Y } from "./layout.ts";
import { PICTURE } from "./pictures";
import { covered, hash2, roomBehind } from "./rooms";
import { ballGlowAt } from "./sphere";
import { hazeColor } from "./sky";
import { weatherOf } from "./weather";

type V3 = Node<"vec3">;

/** The material of everything that BlockWriter writes: walls with their windows, and roofs. */
export function blockMaterial(levels: Levels, shade: CityShade, rooms: Texture): MeshBasicNodeMaterial {
  const { clouds } = shade;
  const weather = weatherOf(levels);
  const { clock, wet } = weather;
  const { night } = levels;

  const m = new MeshBasicNodeMaterial();
  m.name = "City";
  m.fragmentNode = Fn(() => {
    const info = attribute<"vec4">("info", "vec4").toVar();
    const kind = floor(info.x.add(0.01)).toVar();
    const seed = floor(info.y.mul(SEEDS).add(0.5)).div(SEEDS).toVar();
    const n = attribute<"vec4">("normal", "vec4").xyz.normalize().toVar();
    const toneOf = attribute<"vec4">("tone", "vec4").toVar();
    const albedo = toneOf.rgb.mul(toneOf.rgb).toVar();
    const extra = toneOf.a;
    const pane = attribute<"vec4">("pane", "vec4").toVar();
    const p = attribute<"vec2">("cell", "vec2").toVar();
    const at = positionWorld.toVar();
    const away = at.sub(cameraPosition).toVar();
    const distance = away.length().toVar();
    const ray = away.div(distance).toVar();
    // At the rim of a far triangle the place can lie far under the street, where the exp() below would not end.
    const high = at.y.sub(STREET_Y).max(0).toVar();

    // All slopes are taken here, before the shader branches.
    const [cx, cy] = [dFdx(p).toVar(), dFdy(p).toVar()];
    const w = max(abs(cx).add(abs(cy)), 1e-4).toVar();
    const pixel = abs(dFdx(at.xz)).add(abs(dFdy(at.xz))).add(0.01).toVar();
    const along = at.x.add(at.z).toVar();
    const stain = texture(clouds, vec2(along.mul(0.031).add(seed.mul(7)), at.y.mul(0.008))).toVar();
    const mist = texture(clouds, vec2(along.mul(0.0016).add(clock.mul(0.0012)), at.y.mul(0.0052))).r.toVar();

    const { open, inSun, crowd } = lightAround(shade, at, n, high, clock);
    const row = inRow(at).toVar();
    const sun = mix(vec3(...CITY_SUN), ROW_SUN, row).toVar();
    const facing = max(dot(n, sun), 0).toVar();
    const color = vec3(0).toVar();
    const isNight = night.greaterThan(0.001);
    const isDay = night.lessThan(0.999);
    const add = (nightly: () => V3, daily: () => V3): void => {
      If(isNight, () => {
        color.addAssign(nightly().mul(night));
      });
      If(isDay, () => {
        color.addAssign(daily().mul(float(1).sub(night)));
      });
    };

    /** What the air and the street give a plain surface at night, without its colour. */
    const nightAir = vec3(0.013, 0.0135, 0.021)
      .add(vec3(0.026, 0.016, 0.0125).mul(float(1).sub(n.z).mul(0.35).add(0.5)))
      .mul(open)
      .add(vec3(0.26, 0.31, 0.45).mul(weather.flash).mul(max(dot(n, vec3(weather.flashAt)), 0).add(0.1)).mul(open).mul(0.35))
      .add(dragonLightAt(at, n))
      .add(ballGlowAt(levels, at, n))
      .add(moonOn(levels, n).mul(open).mul(0.28))
      .toVar();
    const streetLight = streetGlow(high).toVar();
    const dayAir = dayGlow(n, open).toVar();

    If(kind.lessThan(KIND.wall + 0.5), () => {
      const cell = floor(p).toVar();
      const f = fract(p).toVar();
      // A home has no shop on its lowest floor.
      const shop = step(p.y, 1).mul(step(extra, 0.002)).toVar();
      const [left, right] = [mix(pane.x, 0.05, shop), mix(pane.y, 0.95, shop)];
      const [low, top] = [mix(pane.z, 0.08, shop), mix(pane.w, 0.74, shop)];
      const glass = covered(p.x, left, right, w.x).mul(covered(p.y, low, top, w.y)).clamp(0, 1).toVar();
      // 1 where a window is large enough on the screen to look into it.
      const close = smoothstep(0.14, 0.035, max(w.x, w.y)).toVar();
      const office = clamp(fract(info.x).mul(4), 0, 1).toVar();
      // Bars part the wide panes of offices and shops.
      const bars = covered(p.x.mul(2).add(0.5), float(0.05), float(0.95), w.x.mul(2)).mul(max(office, shop)).add(float(1).sub(max(office, shop))).clamp(0, 1).toVar();
      const texel = cell.add(0.5).add(floor(vec2(seed.mul(251), seed.mul(83)))).div(PICTURE);
      const room = texture(rooms, texel).grad(cx.div(PICTURE), cy.div(PICTURE)).toVar();
      const use = fract(info.x).mul(4).toVar();
      const lit = mix(mix(room.r, room.g, clamp(use, 0, 1)), room.b, clamp(use.sub(1), 0, 1)).toVar();
      // A few people switch their lamp now and then.
      const switches = step(0.82, room.a).mul(step(room.a, 0.88));
      lit.mulAssign(mix(1, smoothstep(-0.06, 0.06, sin(clock.mul(0.045).add(room.a.mul(900)))), switches));
      const own = hash2(cell.add(seed.mul(61))).toVar();
      // In a home most rooms are dark: people sit in one of them.
      lit.mulAssign(mix(1, step(own, 0.45), step(0.002, extra).mul(row.oneMinus())));
      const blind = mix(1, float(1).sub(smoothstep(0, 0.03, f.y.sub(mix(1.02, 0.45, own))).mul(0.62)), close).toVar();
      const soiled = stain.g.mul(0.42).add(0.76).toVar();

      const inner = float(1).toVar();
      const roomColor = vec3(1).toVar();
      If(close.greaterThan(0.01).and(lit.greaterThan(0.02)), () => {
        const t = cross(vec3(0, 1, 0), n);
        const size = vec2(left.sub(right), low.sub(top)).abs();
        const inAt = f.sub(vec2(left, low)).div(size).clamp(0, 1);
        const into = vec3(dot(ray, t).div(3), ray.y.div(2.8), dot(ray, n).negate().div(4.2));
        roomColor.assign(mix(vec3(1), roomBehind(inAt, into, own, room.a), close));
        inner.assign(1);
      });

      add(
        () => {
          const homely = mix(vec3(1, 0.47, 0.15), vec3(1, 0.68, 0.38), own);
          const cool = mix(vec3(1, 0.72, 0.42), vec3(0.62, 0.83, 1), step(0.7, fract(seed.mul(5.3))));
          // Ceiling lamps: an office is brightest under its ceiling, and no two floors burn alike.
          const ceiling = mix(1, smoothstep(0.1, 0.95, f.y).mul(0.9).add(0.42), office.mul(smoothstep(0.5, 0.2, w.y)));
          const mood = mix(1, hash2(vec2(cell.y, seed.mul(97))).pow(1.5).mul(0.95).add(0.2), office);
          const tv = step(0.93, room.a).mul(close);
          const tint = mix(mix(homely, cool, clamp(use, 0, 1)), vec3(0.42, 0.62, 1), tv);
          const shops = mix(vec3(1, 0.68, 0.36), mix(vec3(0.6, 0.9, 1), vec3(1, 0.42, 0.34), step(0.8, own)), step(0.62, own));
          const glow = tint.mul(lit).mul(mix(1.55, 1.2, office)).mul(ceiling).mul(mood).mul(blind).mul(roomColor);
          const front = shops.mul(step(0.24, room.a)).mul(1.15);
          const rooms_ = mix(glow, front, shop);
          // Some tall houses wash their own top with light.
          const washed = step(62, info.z).mul(step(0.52, fract(seed.mul(7.7)))).mul(row.oneMinus());
          const flood = floodLight(high, info.z).mul(extra).mul(row).mul(1.5).toVar();
          const crown = mix(vec3(1, 0.62, 0.3), vec3(0.5, 0.72, 1), step(0.6, fract(seed.mul(3.1)))).mul(exp(info.z.sub(high).max(0).mul(-0.13))).mul(0.42).mul(washed);
          const wall = albedo.mul(soiled).mul(nightAir.add(streetLight).add(crown).add(flood));
          const mirror = hazeColor(levels, ray.reflect(n)).mul(mix(0.16, 0.3, info.w)).mul(open).add(streetLight.mul(0.05));
          // From this far the light on a landmark counts more than its rooms, or all its windows are one glare.
          const behindPane = mirror.add(rooms_.mul(mix(1, 0.42, row))).add(albedo.mul(flood).mul(info.w.mul(0.8).add(0.1)));
          return mix(wall, behindPane.mul(bars), glass);
        },
        () => {
          // The frame throws a shadow on the glass below it.
          const recess = mix(0.82, mix(0.42, 1, smoothstep(top, top.sub(0.12), f.y)), close);
          const wall = albedo.mul(soiled).mul(SUNLIGHT.mul(facing).mul(inSun).add(dayAir).add(vec3(0.12, 0.1, 0.08).mul(open)));
          const bounce = ray.reflect(n).toVar();
          const slant = float(1).sub(abs(dot(ray, n))).max(0).pow(4);
          // Each pane sits a little crooked, so a glass front breaks the sky it shows into squares.
          const tilt = bounce.y.add(own.sub(0.5).mul(0.16)).toVar();
          const above = mix(vec3(0.4, 0.56, 0.82), vec3(0.05, 0.14, 0.4), smoothstep(-0.05, 0.6, tilt));
          const sky = mix(vec3(0.17, 0.17, 0.18), above, smoothstep(-0.3, 0.02, tilt.add(high.sub(crowd).mul(0.006))));
          // Coloured glass colours what it mirrors.
          const mirror = mix(sky, sky.mul(albedo.mul(1.9).add(0.12)), row.mul(info.w));
          const shiny = mix(mix(0.22, 0.5, info.w), 0.95, slant);
          const dark = mix(vec3(0.03, 0.036, 0.042), vec3(0.42, 0.39, 0.34), step(0.8, own).mul(blind).mul(0.5)).mul(open);
          const glint = SUNLIGHT.mul(exp(dot(bounce, sun).sub(1).mul(240))).mul(inSun).mul(6);
          return mix(wall, dark.add(mirror.mul(shiny)).mul(recess).add(glint).mul(bars.mul(0.7).add(0.3)), glass);
        },
      );
    })
      .Else(() => {
        const flat = smoothstep(0.7, 0.95, n.y).toVar();
        const rough = albedo.mul(mix(0.75, 1.12, stain.g)).toVar();
        // Rows of clay tiles: courses down the slope, and the round of each tile along them.
        const tiled = step(0.9, extra).toVar();
        const course = at.y.div(0.105);
        const barrel = mix(at.x, at.z, step(abs(n.z), abs(n.x))).div(0.3);
        const fineTiles = smoothstep(0.75, 0.25, pixel.x.max(pixel.y).div(0.3)).mul(tiled);
        const relief = smoothstep(0, 0.45, fract(course)).mul(0.3).add(0.7).mul(sin(barrel.mul(6.2832)).mul(0.16).add(0.92));
        rough.mulAssign(mix(1, relief, fineTiles));
        rough.mulAssign(mix(1, hash2(floor(vec2(barrel.div(2), course.div(2)))).mul(0.3).add(0.85), fineTiles));
        add(
          () => {
            const puddle = smoothstep(0.46, 0.66, texture(clouds, at.xz.mul(0.045)).level(float(1)).r).mul(flat).mul(wet).mul(tiled.oneMinus());
            const cell = floor(at.xz.div(ROOF_LAMPS.gap).add(0.5)).toVar();
            const has = step(fract(cell.x.add(cell.y.mul(2)).div(ROOF_LAMPS.one).add(0.05)), 0.1).mul(step(extra, 0.5));
            const off = at.xz.sub(cell.mul(ROOF_LAMPS.gap)).toVar();
            const reach = smoothstep(ROOF_LAMPS.gap * 0.5, 0.6, off.length());
            const pool = vec3(1, 0.56, 0.24).mul(has).mul(reach.mul(reach)).mul(smoothstep(200, 120, distance)).mul(mix(0.12, 1.25, flat));
            const lit = rough.mul(nightAir.mul(mix(1.25, 2.6, flat)).add(streetLight).add(pool));
            return mix(lit.mul(mix(1, 0.7, wet)), hazeColor(levels, vec3(0.2, 0.25, 0.95)).mul(0.62), puddle.mul(0.7));
          },
          () => rough.mul(SUNLIGHT.mul(facing).mul(inSun).add(dayAir.mul(1.05))),
        );
      });

    const { haze, fog, glare } = airTo(levels, ray, distance, high, mist);
    color.assign(mix(color, haze.mul(1.12), cloudCap(levels, high, mist)));
    return vec4(mix(color, haze, fog).mul(glare), 1);
  })();

  return m;
}
