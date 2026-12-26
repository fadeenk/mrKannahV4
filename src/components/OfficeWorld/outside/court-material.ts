import { DoubleSide } from "three";
import { MeshBasicNodeMaterial, type Node } from "three/webgpu";
import { abs, attribute, cameraPosition, cross, dFdx, dFdy, dot, faceDirection, float, Fn, If, max, mix, positionGeometry, positionWorld, smoothstep, step, texture, varying, vec2, vec3, vec4 } from "three/tsl";
import type { Levels } from "../render/levels";
import { pixelAt } from "../render/pixel-size";
import { airTo, SUNLIGHT } from "./city-light";
import { LAMPLIGHT, type CourtLight } from "./court-light";
import { courtPane } from "./court-panes";
import { drawClay, drawEarth, drawLeaves, drawLouver, drawMouths, drawPlain, drawStucco, drawTile, drawWater, drawWood, wireNormal, type Skin, type Spot } from "./court-surfaces";
import { PART, THICKEST } from "./court-writer.ts";
import { STREET_Y } from "./layout.ts";
import { dayOn, nightOn, reachOf, TO_CITY_SUN, type QuarterShade } from "./quarter-light";
import { skyLight } from "./sky";
import { weatherOf } from "./weather";

type V3 = Node<"vec3">;

/** Half the width of the thinnest wire on the picture, pixels. A thinner one stays as wide and gets clearer instead. */
const THINNEST = 0.6;

/** The one material of the Spanish court. */
export function courtMaterial(levels: Levels, shade: QuarterShade, light: CourtLight): MeshBasicNodeMaterial {
  const { clouds } = shade;
  const { clock, wet } = weatherOf(levels);
  const { night } = levels;
  const own: QuarterShade = { ...shade, sun: light.sun, moon: light.moon };

  const m = new MeshBasicNodeMaterial();
  m.name = "Court";
  m.side = DoubleSide;
  // Only the wires let anything through. They come last in the geometry, and the depth keeps the rest in order.
  m.transparent = true;
  m.forceSinglePass = true;

  const infoOf = attribute<"vec4">("info", "vec4");
  const toneOf = attribute<"vec4">("tone", "vec4");
  const cellOf = attribute<"vec2">("cell", "vec2");
  const normalOf = attribute<"vec4">("normal", "vec4").xyz as unknown as V3;
  const isWire = step(PART.wire - 0.5, infoOf.x.mul(255));
  const width = Fn(() => {
    const [thick, distance] = [infoOf.w.mul(THICKEST), cameraPosition.sub(positionGeometry).length()];
    return vec2(thick, max(thick, pixelAt(distance).mul(THINNEST)));
  })();
  m.positionNode = Fn(() => {
    const across = cross(normalOf, cameraPosition.sub(positionGeometry)).normalize();
    return positionGeometry.add(across.mul(cellOf.x.mul(width.y).mul(isWire)));
  })();

  const flat = <T extends "vec3" | "vec4">(node: Node<T>): Node<T> => (varying(node) as unknown as { setInterpolation(kind: string): Node<T> }).setInterpolation("flat");
  const info = flat(infoOf);
  const tone = flat(toneOf);
  const normal = varying(normalOf);
  const cell = varying(cellOf);
  const clear = varying(mix(1, width.x.div(width.y), isWire));

  m.fragmentNode = Fn(() => {
    const kind = info.x.mul(255).toVar();
    const at = positionWorld.toVar();
    const away = at.sub(cameraPosition).toVar();
    const distance = away.length().toVar();
    const ray = away.div(distance).toVar();
    const high = at.y.sub(STREET_Y).max(0).toVar();
    const wire = step(PART.wire - 0.5, kind).toVar();
    const n = mix(normal.normalize().mul(faceDirection), wireNormal(normal, ray, cell.x), wire).normalize().toVar();

    // All slopes are taken here, and all depths compared, before the shader branches.
    const wide = max(abs(dFdx(cell)), abs(dFdy(cell))).max(1e-4).toVar();
    const level = step(0.7, abs(n.y)).toVar();
    const sideways = step(0.5, abs(n.x)).toVar();
    const place = mix(vec2(mix(at.x, at.z, sideways).add(n.x.mul(3.7)).add(n.z.mul(1.9)), at.y), at.xz, level).toVar();
    const [slopeX, slopeY] = [dFdx(place).toVar(), dFdy(place).toVar()];
    const pixel = max(dFdx(at).length(), dFdy(at).length()).toVar();
    const mist = texture(clouds, vec2(at.x.add(at.z).mul(0.0016).add(clock.mul(0.0012)), at.y.mul(0.0052))).r.toVar();
    const around = reachOf(levels, own, at, n, high);
    const open = light.open(at, n).mul(tone.a).toVar();
    // A street lamp hangs lower than the roofs, so it lights walls and ground alone.
    const streets = around.streets.mul(mix(1, smoothstep(6.4, 4.4, high), step(0.25, n.y)));
    const reach = { ...around, open, streets };

    const spot: Spot = {
      levels, clouds, cell, wide, at, n, ray, pixel, high, place, slopeX, slopeY,
      seed: info.y,
      use: info.z.mul(255),
      more: info.w.mul(255),
      right: mix(mix(vec3(1, 0, 0), vec3(0, 0, 1), sideways), vec3(1, 0, 0), level),
      up: mix(vec3(0, 1, 0), vec3(0, 0, 1), level),
    };
    const skin: Skin = {
      albedo: tone.rgb.mul(tone.rgb).toVar(),
      normal: n.toVar(),
      dim: float(1).toVar(),
      gloss: float(0).toVar(),
      soaks: float(0.2).toVar(),
      thin: float(0).toVar(),
    };
    /** Light that needs no lamp: panes and the lamps themselves. */
    const glow = vec3(0).toVar();
    const clearness = float(1).toVar();
    const is = (part: number): Node<"bool"> => kind.lessThan(part + 0.5) as unknown as Node<"bool">;
    If(is(PART.stucco), () => drawStucco(spot, skin))
      .ElseIf(is(PART.tile), () => drawTile(spot, skin))
      .ElseIf(is(PART.plain), () => drawPlain(spot, skin))
      .ElseIf(is(PART.pane), () => {
        const daylight = dayOn(reach, n, 1);
        glow.assign(courtPane({ levels, place: cell, size: tone.rgb.mul(tone.rgb).mul(4), pixel, seed: info.y, use: info.z.mul(255), n, ray, daylight }));
        skin.albedo.assign(vec3(0));
        skin.soaks.assign(0);
      })
      .ElseIf(is(PART.leaves), () => drawLeaves(spot, skin))
      .ElseIf(is(PART.clay), () => drawClay(spot, skin))
      .ElseIf(is(PART.wood), () => drawWood(spot, skin))
      .ElseIf(is(PART.lamp), () => {
        glow.assign(tone.rgb.mul(tone.rgb).mul(night.mul(6).add(0.12)));
        skin.albedo.mulAssign(0.4);
      })
      .ElseIf(is(PART.earth), () => drawEarth(spot, skin))
      .ElseIf(is(PART.water), () => drawWater(spot, skin))
      .ElseIf(is(PART.louver), () => drawLouver(spot, skin))
      .ElseIf(is(PART.mouth), () => drawMouths(spot, skin))
      .Else(() => {
        skin.gloss.assign(0.3);
        // Falling water: strands that slide down and let the stone behind them show.
        If(spot.use.greaterThan(0.5), () => {
          const strand = texture(clouds, vec2(cell.x.mul(0.05).add(info.y), cell.y.mul(0.55).sub(clock.mul(0.9)))).level(float(0));
          clearness.assign(strand.g.mul(1.1).sub(0.12).clamp(0.12, 0.8).mul(cell.x.mul(cell.x).mul(0.6).oneMinus()));
          skin.gloss.assign(0.7);
        });
      });

    const { albedo, dim, thin } = skin;
    // Rain wets what lies open to the sky and runs down the walls a little.
    const film = wet.mul(night).mul(skin.soaks).mul(smoothstep(-0.1, 0.75, n.y).mul(0.85).add(0.15)).mul(smoothstep(0.25, 0.6, open)).toVar();
    const sharp = max(skin.gloss, film).toVar();
    const lamps = light.lamps(at, skin.normal, ray, sharp, thin).toVar();
    const slant = float(1).sub(dot(ray, skin.normal).negate().max(0)).max(0).pow(5).toVar();
    const mirror = vec3(0).toVar();
    If(film.greaterThan(0.2), () => {
      mirror.assign(LAMPLIGHT.mul(light.streaks(at, skin.normal, ray)).mul(slant.mul(0.9).add(0.05)).mul(film).mul(0.05));
    });
    If(sharp.greaterThan(0.03), () => {
      const bounce = ray.reflect(skin.normal).toVar();
      const shine = mix(0.04, 1, slant).mul(sharp).toVar();
      mirror.addAssign(skyLight(levels, vec3(bounce.x, abs(bounce.y), bounce.z)).mul(open).mul(shine));
      const glint = max(dot(bounce, TO_CITY_SUN), 0).pow(mix(20, 260, sharp)).mul(sharp.mul(sharp)).mul(3);
      mirror.addAssign(SUNLIGHT.mul(glint).mul(reach.inSun).mul(night.oneMinus()));
    });

    const color = vec3(0).toVar();
    If(night.greaterThan(0.001), () => {
      const warm = LAMPLIGHT.mul(lamps.x);
      const lit = nightOn(levels, reach, at, skin.normal, high).add(warm);
      const wetter = mix(1, 0.6, film);
      color.addAssign(albedo.mul(wetter).mul(lit).mul(dim).add(LAMPLIGHT.mul(lamps.y).mul(mix(0.05, 1, slant)).mul(sharp.mul(sharp).mul(0.8).add(0.2))).mul(night));
    });
    If(night.lessThan(0.999), () => {
      const day = dayOn(reach, skin.normal, 1).toVar();
      // The sun shines through leaves from behind.
      day.addAssign(SUNLIGHT.mul(max(dot(skin.normal, TO_CITY_SUN).negate(), 0)).mul(reach.inSun).mul(thin));
      color.addAssign(albedo.mul(day).mul(dim).mul(night.oneMinus()));
    });
    color.addAssign(mirror.add(glow));

    const { haze, fog, glare } = airTo(levels, ray, distance, high, mist);
    return vec4(mix(color, haze, fog).mul(glare), clear.mul(clearness));
  })() as unknown as Node<"vec4">;
  return m;
}
