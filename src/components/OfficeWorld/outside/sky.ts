import { BackSide, SphereGeometry, Vector3, type Texture } from "three";
import { Mesh, MeshBasicNodeMaterial, Node, NodeUpdateType, type NodeFrame, type WebGPURenderer } from "three/webgpu";
import {
  cameraPosition,
  clamp,
  dot,
  exp,
  float,
  Fn,
  If,
  max,
  mix,
  positionLocal,
  positionWorld,
  smoothstep,
  texture,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { SUN_DIRECTION } from "@site/src/data/office-world";
import type { Levels } from "../render/levels";
import { DIRECTION } from "./layout.ts";
import { mountainPictures, withMountains } from "./mountains";
import { buildClouds, mixKinds, type CloudKind } from "./sky-clouds";
import { buildMoon, fromMoon, MOON, moonAir, nearMoon, TO_MOON } from "./sky-moon";
import { weatherOf, type Weather } from "./weather";

type F = Node<"float">;
type V3 = Node<"vec3">;

/** The heaps take their light from the side, like the row: from the sun in the picture they would all be grey. */
const HEAPS_SUN = new Vector3(0.85, 0.5, -0.1).normalize();
/** Toward the sun. */
export const TO_SUN = vec3(-SUN_DIRECTION[0], -SUN_DIRECTION[1], -SUN_DIRECTION[2]);
/** Toward the middle of the row of landmarks. Its lamps light the clouds there. */
const DOWNTOWN = vec3(0, 0, 1);

const CITY_GLOW = vec3(0.075, 0.05, 0.058);
const HIGH_GLOW = vec3(0.034, 0.034, 0.062);
const NIGHT_BLUE = vec3(0.0075, 0.0115, 0.024);

/** The clear night overhead and at the horizon. */
const CLEAR_HIGH = vec3(0.0058, 0.0092, 0.022);
const CLEAR_LOW = vec3(0.03, 0.035, 0.056);

/** Heaps in the sun, the few clouds that drift past the moon, and the deep closed clouds of a rainy night. */
const FAIR: CloudKind = { cover: 0, base: 1.35, top: 3, dense: 9, span: 10, ragged: 0, heaped: 1, patchy: 0, clean: 0, whole: 1 };
const MOONLIT: CloudKind = { cover: 0.45, base: 1.6, top: 2.3, dense: 3, span: 11, ragged: 0.5, heaped: 0.15, patchy: 0.9, clean: 1, whole: 0 };
const RAINY: CloudKind = { cover: 0.96, base: 0.95, top: 3, dense: 4, span: 10, ragged: 0.5, heaped: 0.6, patchy: 0.4, clean: 0, whole: 0 };

/** 0 behind the house to 1 over the tall part of the city. */
const towardCity = (direction: V3): F => dot(direction, DOWNTOWN).mul(0.5).add(0.5);

/** How dense the lamps of the row stand along a direction, 0 to 1: most at its two groups of high houses. */
const rowAt = (direction: V3): F => {
  const s = direction.x.mul(DIRECTION);
  const lobe = (at: number, half: number): F => exp(s.sub(at).div(half).pow2().negate());
  return lobe(0.3, 0.3).add(lobe(-0.42, 0.26)).add(lobe(-0.04, 0.22).mul(0.6)).min(1).mul(smoothstep(0, 0.5, direction.z));
};

/** The dome of warm light over the row: amber low, some rose above, gone long before the moon. */
export const cityDome = (direction: V3, dense: F = rowAt(direction).toVar()): V3 => {
  const up = max(direction.y, 0);
  return vec3(0.62, 0.275, 0.072)
    .mul(exp(up.mul(-17)))
    .add(vec3(0.046, 0.018, 0.0144).mul(exp(up.mul(-12))))
    .mul(dense.mul(0.85).add(smoothstep(-0.2, 0.7, direction.z).mul(0.15)));
};

/** Light that the lightning sends from its place in the clouds along a direction. */
const flashTo = (weather: Weather, direction: V3, width: number): F =>
  exp(dot(direction, vec3(weather.flashAt)).sub(1).mul(width)).mul(weather.flash);

/**
 * Colour of the air near the horizon: what the haze between two rows of houses shows. `moon` is the cosine of the angle
 * to the moon, or `nearMoon` for the air that the eye sees along `direction`.
 */
export function hazeColor(levels: Levels, direction: V3, moon: F = dot(direction, TO_MOON)): V3 {
  const weather = weatherOf(levels);
  const front = towardCity(direction);
  const up = max(direction.y, 0);
  const glow = mix(HIGH_GLOW, CITY_GLOW, exp(up.mul(-8)));
  // Clear air holds less of the city's light, and more of the sky's.
  const night = mix(NIGHT_BLUE, glow, front.mul(0.8).add(0.08).mul(exp(up.mul(-2.6))))
    .mul(mix(0.8, 1, weather.closed))
    .add(cityDome(direction).mul(mix(0.2, 0.22, weather.closed)))
    .add(moonAir(moon).mul(weather.closed.oneMinus()).mul(0.3))
    .add(vec3(0.42, 0.5, 0.72).mul(flashTo(weather, direction, 5)).mul(0.16));
  const sunward = max(dot(direction, TO_SUN), 0);
  const day = mix(vec3(0.3, 0.42, 0.62), vec3(1.2, 1.02, 0.8), sunward.pow(5).mul(0.3));
  return mix(day, night, levels.night);
}

/**
 * The blurred light of the sky and the city along a world direction, in the unit of the light maps. It has no
 * textures and few steps, so every pixel of an object outdoors may ask for it, for its normal and its mirror
 * direction alike. The house stands behind: from there comes only what its wall sends back.
 */
export function skyLight(levels: Levels, direction: V3): V3 {
  const weather = weatherOf(levels);
  const up = direction.y;
  const house = smoothstep(0.1, 0.85, direction.z.negate());
  const horizon = exp(up.abs().mul(-3.4));

  const nightSky = mix(vec3(0.017, 0.0185, 0.027), hazeColor(levels, direction).mul(0.95), horizon);
  const streets = mix(vec3(0.05, 0.029, 0.014), vec3(0.075, 0.05, 0.036), horizon);
  // Behind the rain clouds the moon is a pale patch; in the clear night its light is where it stands.
  const pale = vec3(0.025, 0.0325, 0.0475).mul(exp(dot(direction, TO_SUN).sub(1).mul(5)));
  const own = mix(moonAir(dot(direction, TO_MOON)), pale, weather.closed);
  const flash = vec3(0.42, 0.5, 0.72).mul(flashTo(weather, direction, 2)).mul(0.3);
  const nightOpen = mix(streets, nightSky, smoothstep(-0.35, 0.2, up)).add(own).add(flash);
  const night = mix(nightOpen, vec3(0.056, 0.043, 0.03), house.mul(0.85));

  const blue = mix(vec3(0.72, 0.84, 1), vec3(0.26, 0.44, 0.82), clamp(up.mul(1.3), 0, 1));
  const glare = vec3(1.25, 1.05, 0.8).mul(exp(dot(direction, TO_SUN).sub(1).mul(7)));
  const roofs = mix(vec3(0.34, 0.33, 0.31), vec3(0.6, 0.64, 0.68), horizon);
  const dayOpen = mix(roofs, blue.add(glare), smoothstep(-0.3, 0.15, up));
  const day = mix(dayOpen, vec3(0.58, 0.5, 0.41), house.mul(0.8));
  return mix(day, night, levels.night);
}

/** How much light a cloud sends on by `g`, the lean of its drops toward forward. 1 is the average over all directions. */
const lean = (cos: F, g: number): F => float(1 - g * g).div(cos.mul(-2 * g).add(1 + g * g).pow(1.5));

/** Colours a material, and runs `each` once for every camera that sees it, before it is drawn. */
class LivingColor extends Node<"vec4"> {
  static get type(): string {
    return "LivingColor";
  }

  constructor(
    private readonly color: Node<"vec4">,
    private readonly each: (frame: NodeFrame) => void,
  ) {
    super("vec4");
    this.updateBeforeType = NodeUpdateType.RENDER;
  }

  setup(): Node<"vec4"> {
    return this.color;
  }

  updateBefore(frame: NodeFrame): undefined {
    this.each(frame);
    return undefined;
  }
}

/** The sky itself: clouds that the city lights from below over a night with a huge moon, or a summer sky with the sun. */
export function buildSky(levels: Levels, soft: Texture, renderer: WebGPURenderer, load: (url: string) => Promise<Texture>): Mesh {
  const weather = weatherOf(levels);
  const { closed } = weather;
  const clouds = buildClouds(weather.clock);
  clouds.prepare(renderer);
  const mountains = mountainPictures();
  const open = closed.oneMinus().mul(levels.night);
  /** What the haze over the horizon leaves of the sky behind it. */
  const clear = (d: V3): F => exp(max(d.y, 0).mul(-9)).mul(0.72).oneMinus();
  const moon = buildMoon({
    weather,
    clouds: soft,
    open,
    load,
    hidden: (d) => clouds.look(d).a.oneMinus().mul(clear(d)).oneMinus(),
  });

  const nightSky = (d: V3, c: Node<"vec4">, dense: F, from: Node<"vec2">, near: F): V3 => {
    const up = max(d.y, 0).toVar();
    const front = towardCity(d);
    const glow = exp(up.mul(-2.2)).mul(front.mul(front).mul(0.85).add(0.15)).toVar();
    const night = mix(CLEAR_HIGH, CLEAR_LOW, exp(up.mul(-5))).add(moon.behind(d, from, near));
    // Over the rain clouds lies one more even layer.
    const flat = d.xz.div(up.add(0.2)).mul(0.05).add(vec2(0.0011, -0.0007).mul(weather.clock));
    const layer = texture(soft, flat).r.mul(0.7).add(0.5);
    const upper = mix(vec3(0.0085, 0.0112, 0.021), vec3(0.03, 0.027, 0.04), glow).mul(layer);
    const behind = mix(night, upper, smoothstep(0.25, 0.9, closed));

    const light = mix(vec3(0.215, 0.265, 0.36), vec3(0.075, 0.093, 0.135), closed);
    // A cloud before the moon shines at its rims, and never as bright as the moon itself.
    const phase = lean(near, 0.72).mul(0.42).add(lean(near, 0.1).mul(0.5)).min(mix(2.6, 9, closed));
    const city = mix(vec3(0.05, 0.042, 0.068), vec3(0.078, 0.043, 0.041), exp(up.mul(-4.2))).mul(glow).mul(mix(0.5, 1, closed));
    // Low clouds take the light of the row on their undersides, rain clouds most of it.
    const lamps = cityDome(vec3(d.x, up.mul(0.62), d.z), dense).mul(mix(1.6, 0.5, closed));
    const high = mix(CLEAR_HIGH.mul(1.6), vec3(0.012, 0.0155, 0.028), closed);
    const flash = vec3(0.62, 0.72, 1).mul(flashTo(weather, d, 9)).mul(c.b.mul(1.5).add(c.r));
    return behind
      .mul(c.a.oneMinus())
      .add(light.mul(phase).mul(c.r))
      .add(city.add(lamps).mul(c.g))
      .add(high.mul(c.b))
      .add(flash);
  };

  const daySky = (d: V3, c: Node<"vec4">): V3 => {
    const up = max(d.y, 0).toVar();
    const near = dot(d, TO_SUN).toVar();
    const toSun = max(near, 0).toVar();
    // Deep blue overhead, paler below, and warm over the ground.
    const blue = vec3(0.036, 0.09, 0.34).add(vec3(0.06, 0.33, 1.25).mul(exp(up.mul(-4.5)))).add(vec3(1.1, 1.03, 0.1).mul(exp(up.mul(-16)))).toVar();
    // A thin high veil of long fibres.
    const high = d.xz.div(up.add(0.16)).mul(vec2(0.045, 0.1)).add(vec2(0.0021, -0.0013).mul(weather.clock)).toVar();
    const fibres = texture(soft, vec2(high.x.mul(1.7).add(high.y.mul(0.6)), high.y.mul(5).sub(high.x.mul(0.9)))).g;
    const wisps = smoothstep(0.4, 0.95, texture(soft, high).b).mul(smoothstep(0.2, 0.8, fibres).mul(0.75).add(0.25)).mul(0.1);
    const behind = mix(blue, vec3(0.62, 0.86, 1.3), wisps)
      .add(vec3(1.65, 1.43, 1.1).mul(toSun.pow(160)).add(vec3(0.44, 0.72, 0.96).mul(toSun.pow(9).mul(0.18))))
      .add(vec3(26, 22, 16).mul(smoothstep(0.99955, 0.99985, near)));
    const phase = lean(near, 0.6).mul(0.3).add(lean(near, 0.05).mul(0.7)).min(4);
    return behind
      .mul(c.a.oneMinus())
      .add(vec3(2.15, 1.95, 1.64).mul(phase).mul(c.r))
      .add(vec3(0.36, 0.48, 0.72).mul(c.b))
      .add(vec3(0.2, 0.22, 0.26).mul(c.g));
  };

  const color = Fn(() => {
    const d = positionWorld.sub(cameraPosition).normalize().toVar();
    const c = clouds.look(d).toVar();
    const color = vec3(0).toVar();
    const dense = float(0).toVar();
    const near = float(0).toVar();
    // Only while the light changes does a pixel need both skies.
    If(levels.night.lessThan(1), () => {
      color.addAssign(daySky(d, c).mul(levels.night.oneMinus()));
    });
    If(levels.night.greaterThan(0), () => {
      dense.assign(rowAt(d));
      const from = fromMoon(d).toVar();
      near.assign(nearMoon(d, from));
      color.addAssign(nightSky(d, c, dense, from, near).mul(levels.night));
    });
    // The mountains stand in the haze that everything ends in. The clouds of a rainy night hide them.
    const level = vec3(d.x, 0, d.z).normalize().toVar();
    const haze = hazeColor(levels, level, nearMoon(level)).toVar();
    // The colours of the day's sky have their haze already.
    color.assign(mix(haze, color, max(clear(d), levels.night.oneMinus())));
    color.addAssign(cityDome(d, dense).mul(levels.night).mul(mix(1.3, 0.4, closed)));
    const rim = exp(near.sub(1).mul(9)).mul(open);
    const seen = closed.mul(levels.night).mul(0.92).oneMinus();
    color.assign(withMountains(color, d, { pictures: mountains, haze, night: levels.night, rim, seen }));
    color.assign(mix(color, haze, smoothstep(0.004, -0.05, d.y)));
    return vec4(color.mul(weather.indoors.mul(float(1).sub(levels.night)).mul(0.2).add(1)), 1);
  })();

  const m = new MeshBasicNodeMaterial();
  m.name = "Sky";
  m.side = BackSide;
  m.depthWrite = false;
  // It goes with the camera: far out in the city, the other side of a sky that stays would be cut off.
  m.positionNode = positionLocal.add(cameraPosition);
  let drawn = -1;
  m.fragmentNode = new LivingColor(color, ({ frameId }) => {
    // The room's reflections look at the sky too, in the same frame.
    if (frameId === drawn) return;
    drawn = frameId;
    moon.update((1 - closed.value) * levels.night.value);
    const night = levels.night.value > 0.5;
    clouds.update(renderer, {
      kind: night ? mixKinds(MOONLIT, RAINY, closed.value) : FAIR,
      light: night ? MOON : HEAPS_SUN,
      clock: weather.clock.value,
      still: weather.calm,
    });
  });
  const sky = new Mesh(new SphereGeometry(600, 32, 16), m);
  sky.name = "Sky";
  // Drawn after everything solid, so that only the pixels it really shows cost anything.
  sky.renderOrder = 4;
  sky.frustumCulled = false;
  sky.add(moon.stars);
  // Whoever frees the sky's mesh frees its pictures too.
  sky.geometry.addEventListener("dispose", () => {
    clouds.dispose();
    moon.dispose();
    mountains.crests.dispose();
    mountains.slopes.dispose();
  });
  return sky;
}
