import type { MeshStandardNodeMaterial, Node } from "three/webgpu";
import {
  abs,
  cameraPosition,
  cameraViewMatrix,
  clamp,
  dot,
  exp,
  float,
  floor,
  Fn,
  fract,
  materialColor,
  materialRoughness,
  max,
  mix,
  normalViewGeometry,
  normalWorldGeometry,
  positionWorld,
  sin,
  smoothstep,
  step,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import type { Levels } from "../render/levels";
import { BULBS, RAIL, ROOF_LAMP, SLAB } from "./balcony-layout";
import { rings } from "./relief";
import { hash2 } from "./rooms";
import { skyLight } from "./sky";
import { rowAlong } from "./strip-band";
import { weatherOf, type Weather } from "./weather";

type F = Node<"float">;
type V3 = Node<"vec3">;

/** One slab of the floor with its joint, and the corner where the first begins, metres. */
const PAVER = { size: 0.49, x: 0.18, z: 0.19 } as const;

export const paverAt = (at: V3): Node<"vec2"> => floor(at.xz.sub(vec2(PAVER.x, PAVER.z)).div(PAVER.size));

/** 1 where the rain reaches the floor: the wind carries it an arm's length under the slab. */
function wetness({ wet }: Weather, levels: Levels): F {
  const p = positionWorld;
  const ragged = sin(p.x.mul(5.3)).add(sin(p.x.mul(12.7).add(1.1)).mul(0.5)).mul(0.06).add(hash2(paverAt(p).add(7)).mul(0.07));
  const front = smoothstep(SLAB.edge - 0.62, SLAB.edge - 0.3, p.z.add(ragged));
  const ends = smoothstep(0.34, 0.2, p.x).add(smoothstep(2.96, 3.1, p.x));
  return max(front, ends.clamp(0, 1)).mul(wet).mul(levels.night);
}

/** What a film of water shows of the balcony's lamps and the city, for the pixel's surface with the world normal `n`. */
const mirrored = (levels: Levels, normal: V3): V3 =>
  Fn(() => {
    const n = normal.toVar();
    const ray = positionWorld.sub(cameraPosition).normalize().toVar();
    const cos = clamp(dot(ray, n).negate(), 0.02, 1);
    const fresnel = float(1).sub(cos).pow(5).mul(0.94).add(0.035);
    const back = ray.reflect(n).toVar();
    const up = max(back.y, 0.04);

    // Where the mirrored ray meets the height of the string, and how far that is from the nearest bulb.
    const far = float(BULBS.y - BULBS.sag / 2)
      .sub(positionWorld.y)
      .div(up)
      .toVar();
    const at = positionWorld.add(back.mul(far)).toVar();
    const place = at.x.sub(BULBS.x0).div(BULBS.step).toVar();
    const row = smoothstep(-0.7, -0.4, place).mul(smoothstep(BULBS.count - 0.3, BULBS.count - 0.6, place));
    const aside = fract(place.add(0.5)).sub(0.5).mul(BULBS.step);
    const wide = far.mul(0.013).add(0.024).toVar();
    // Water stretches a mirrored light toward the viewer.
    const deep = at.z.sub(BULBS.z).div(3.2);
    const bulbs = exp(aside.mul(aside).add(deep.mul(deep)).div(wide.mul(wide)).negate())
      .mul(row)
      .mul(vec3(7, 3.7, 1.35));

    const toDome = positionWorld
      .add(back.mul(float(ROOF_LAMP[1]).sub(positionWorld.y).div(up)))
      .sub(vec3(...ROOF_LAMP));
    const dome = exp(dot(toDome, toDome).mul(-42)).mul(vec3(2.3, 1.62, 0.98));
    // More of the city than water returns at this angle, because the blurred sky leaves out its bright windows.
    const city = skyLight(levels, back).mul(fresnel.add(0.16));
    const strip = rowAlong(levels, positionWorld, back, 1.6).mul(fresnel.add(0.3));
    return bulbs.add(dome).mul(fresnel).mul(step(0.02, back.y)).add(city).add(strip);
  })();

const colorOf = (m: MeshStandardNodeMaterial): Node<"vec4"> =>
  vec4((m.colorNode ?? materialColor) as unknown as Node<"vec4">);
const roughnessOf = (m: MeshStandardNodeMaterial): F => float((m.roughnessNode ?? materialRoughness) as F);
const add = (m: MeshStandardNodeMaterial, light: V3): void => {
  m.emissiveNode = m.emissiveNode ? vec3(m.emissiveNode as V3).add(light) : light;
};

/** Slabs that differ from each other, dark and shining where they are wet, with rings where drops land. */
export function dressFloor(m: MeshStandardNodeMaterial, levels: Levels): void {
  const weather = weatherOf(levels);
  const paver = paverAt(positionWorld);
  const isFloor = smoothstep(0.7, 0.95, normalWorldGeometry.y).mul(step(positionWorld.y, 0.02));
  const soaked = wetness(weather, levels).mul(isFloor);
  const own = mix(1, hash2(paver.add(3)).mul(0.2).add(0.9), isFloor);
  const color = colorOf(m);
  m.colorNode = vec4(color.rgb.mul(own).mul(mix(1, 0.5, soaked)), 1);
  m.roughnessNode = mix(roughnessOf(m), 0.09, soaked);

  const slope = rings(positionWorld.xz, weather.clock, weather.rain).mul(soaked).mul(0.55);
  const wave = cameraViewMatrix.mul(vec4(slope.x, 0, slope.y, 0)).xyz;
  const base = m.normalNode ? vec3(m.normalNode as V3) : normalViewGeometry;
  m.normalNode = mix(base, normalViewGeometry, soaked).add(wave).normalize();

  // No slab lies quite flat, so each breaks the line of lights in its own place.
  const lean = vec2(hash2(paver.add(11)), hash2(paver.add(23)))
    .sub(0.5)
    .mul(0.03);
  const uneven = vec2(sin(positionWorld.x.mul(23).add(positionWorld.z.mul(9))), sin(positionWorld.z.mul(27).sub(positionWorld.x.mul(7)))).mul(0.006);
  const water = vec3(slope.x.mul(0.35).add(lean.x).add(uneven.x), 1, slope.y.mul(0.35).add(lean.y).add(uneven.y)).normalize();
  add(m, mirrored(levels, water).mul(soaked));
}

/** Drops that stand on the handrail while it rains. */
export function dressSteel(m: MeshStandardNodeMaterial, levels: Levels): void {
  const { wet } = weatherOf(levels);
  const p = positionWorld;
  const rail = step(abs(p.y.sub(RAIL.y - 0.01)), 0.02)
    .mul(step(1.5, p.z))
    .mul(smoothstep(0.5, 0.8, normalWorldGeometry.y))
    .mul(levels.night)
    .toVar();
  /** xy is the slope of the drop at the pixel, z its cover. */
  const beads = Fn(() => {
    const grid = p.xz.mul(105).toVar();
    const cell = floor(grid).toVar();
    const h = hash2(cell).toVar();
    const middle = vec2(hash2(cell.add(31)), hash2(cell.add(57)))
      .mul(0.4)
      .add(0.3);
    const off = fract(grid).sub(middle).div(h.mul(0.22).add(0.14)).toVar();
    const cover = smoothstep(1, 0.8, off.length()).mul(step(hash2(cell.add(5)), wet.mul(0.3)));
    return vec3(off.mul(cover), cover);
  })().toVar();
  const film = rail.mul(wet).toVar();
  m.roughnessNode = mix(roughnessOf(m), 0.07, film.mul(0.75));
  const tilt = vec3(beads.x, 0, beads.y).mul(rail);
  m.normalNode = normalViewGeometry.add(cameraViewMatrix.mul(vec4(tilt.mul(0.8), 0)).xyz).normalize();
  add(
    m,
    mirrored(levels, vec3(tilt.x.mul(0.6), 1, tilt.z.mul(0.6)).normalize())
      .mul(film)
      .mul(beads.z.mul(0.9).add(0.45)),
  );
}
