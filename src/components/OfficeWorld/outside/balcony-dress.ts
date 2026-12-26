import { Color, Mesh, type Object3D, type Texture } from "three";
import { MeshStandardNodeMaterial, type Node } from "three/webgpu";
import {
  floor,
  Fn,
  fract,
  materialColor,
  max,
  mix,
  modelWorldMatrix,
  modelWorldMatrixInverse,
  normalView,
  normalViewGeometry,
  normalWorld,
  normalWorldGeometry,
  positionLocal,
  positionView,
  positionViewDirection,
  positionWorld,
  smoothstep,
  step,
  texture,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { dragonLightAt } from "../dragon/dragon-light";
import { tinyDoorLightAt } from "../objects/balcony/tiny-door-light.ts";
import type { Levels } from "../render/levels";
import { BakedSurface } from "../render/surfaces";
import { FLAME, SCONCE, SCONCE_WATTS, TINY_LAMP, WICK } from "./balcony-layout";
import { candle, candleLight, lampOn, moonlight, outdoorLight, OutdoorSurface, rowOn } from "./balcony-light";
import { BONE } from "./house-kit.ts";
import { isBaked, unbakedLight } from "./balcony-unbaked";
import { onWall, pixelOn, PLASTER_TILE, plasterHeight, plasterSkin, plasterTone, relief, stoneHeight, stoneSkin, stoneSlab, stoneUv } from "./house-skin";
import { STREET_Y } from "./layout.ts";
import { hash2 } from "./rooms";
import { weatherOf } from "./weather";
import { dressFloor, dressSteel, paverAt } from "./wet";

type V3 = Node<"vec3">;

/** Up to here the stone belongs to the house and has its joints; past it stands the table. */
const HOUSE_STONE_Z = 0.34;
/** The laths under the roof, and those of the screen: where the first begins, and the way to the next, metres. */
const LATHS = { roof: [0.188, 0.1088], screen: [0.35, 0.04693] } as const;

const high = positionWorld.y.sub(STREET_Y);

/** The plaster of the house around this part goes on here. */
function dressPlaster(m: MeshStandardNodeMaterial, map: Texture, clouds: Texture): void {
  const uv = onWall(positionWorld, normalWorldGeometry);
  const picture = texture(map, uv.div(PLASTER_TILE)).rgb;
  m.colorNode = vec4(plasterSkin(vec3(BONE.r, BONE.g, BONE.b), picture, plasterTone(clouds, uv, high)), 1);
  m.normalNode = relief(positionView, normalViewGeometry, plasterHeight(picture));
  m.roughness = 0.88;
}

/** So does its stone, slab by slab. The floor has its own slabs, honed and a little darker. */
function dressStone(m: MeshStandardNodeMaterial, map: Texture, clouds: Texture): void {
  const uv = onWall(positionWorld, normalWorldGeometry);
  const isFloor = smoothstep(0.7, 0.95, normalWorldGeometry.y).mul(step(positionWorld.y, 0.02)).toVar();
  const paver = paverAt(positionWorld);
  const own = mix(vec3(0.4, 1, 1), vec3(hash2(paver.add(17)).mul(5), 1, 1), isFloor);
  const slab = mix(stoneSlab(uv, pixelOn(uv)), own, max(isFloor, step(HOUSE_STONE_Z, positionWorld.z))).toVar();
  // The veins of one slab of the floor run across those of the next.
  const across = fract(paver.x.add(paver.y).mul(0.5)).mul(2).mul(isFloor);
  const picture = texture(map, stoneUv(mix(uv, uv.yx, across), slab.x)).rgb;
  m.colorNode = vec4(stoneSkin(picture, slab, plasterTone(clouds, uv, high)).mul(mix(vec3(1), vec3(0.94, 0.97, 1.03), isFloor)), 1);
  m.normalNode = relief(positionView, normalViewGeometry, stoneHeight(picture, slab));
  m.roughness = 0.62;
}

/** Each lath has its own shade of the wood. */
function dressWood(m: MeshStandardNodeMaterial): void {
  const number = ([from, pitch]: readonly [number, number]): Node<"float"> => floor(positionWorld.x.sub(from).div(pitch));
  const lath = mix(number(LATHS.screen), number(LATHS.roof).add(40), step(2.5, positionWorld.y));
  const color = vec4(materialColor as unknown as Node<"vec4">);
  m.colorNode = vec4(color.rgb.mul(hash2(vec2(lath, 5)).mul(0.5).add(0.74)), 1);
}

/** The flame shrinks into its wick when it goes out. */
function flameSize(levels: Levels): V3 {
  const { lantern } = weatherOf(levels);
  const wick = vec3(...WICK);
  const world = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz;
  const off = world.sub(wick);
  const size = mix(1, lantern, step(off.length(), 0.06));
  return modelWorldMatrixInverse.mul(vec4(wick.add(off.mul(size)), 1)).xyz;
}

/** Bulbs with a bright middle and a warm skin, the roof lamp's milky dome, and the candle's flame. */
function lampGlow(levels: Levels): V3 {
  const { tinyLamp } = weatherOf(levels);
  return Fn(() => {
    const p = positionWorld;
    const middle = normalView.dot(positionViewDirection).abs();
    const bulb = mix(vec3(1.5, 0.55, 0.13), vec3(9, 5.2, 2.1), middle.pow(2.2));
    const dome = vec3(2.3, 1.62, 0.98).mul(middle.mul(0.45).add(0.6));
    const isDome = step(p.sub(vec3(1.5, 2.56, 0.86)).length(), 0.12);
    const toFlame = p.sub(vec3(...FLAME)).toVar();
    const isFlame = step(toFlame.length(), 0.07);
    const flame = mix(vec3(7, 2.4, 0.5), vec3(9, 6, 2.6), smoothstep(-0.012, 0.012, toFlame.y.negate())).mul(candle(levels));
    const isTiny = step(p.sub(vec3(...TINY_LAMP)).length(), 0.02);
    const lamps = mix(bulb, dome, isDome).mul(mix(1, tinyLamp.mul(0.6), isTiny));
    return mix(lamps.mul(levels.night), flame, isFlame);
  })();
}

/**
 * Gives the balcony part what its bake cannot hold: the light of the candle, the moon and the row, the walls of the house, a wet floor and beads on the rail, and
 * light for the meshes that came without a light map. Returns the function that frees what it made.
 */
export function dressBalcony(root: Object3D, levels: Levels, clouds: Texture): () => void {
  const made: MeshStandardNodeMaterial[] = [];
  const done = new Map<unknown, MeshStandardNodeMaterial>();
  const sun = isBaked(root) ? null : unbakedLight(root, levels);
  root.traverse((o) => {
    if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardNodeMaterial)) return;
    const from = o.material;
    const is = (name: string): boolean => from.name.startsWith(name);
    if (from.name.startsWith("glass:")) return;
    const known = done.get(from);
    if (known) {
      o.material = known;
      return;
    }
    let m: MeshStandardNodeMaterial = from;
    if (is("BalconyBulb")) {
      m = new OutdoorSurface(levels, outdoorLight(levels, positionWorld, normalWorld).add(0.02), "bulb");
      m.name = from.name;
      m.emissiveNode = lampGlow(levels);
      m.positionNode = flameSize(levels);
      m.color = new Color(0.62, 0.54, 0.42);
      m.roughness = 0.12;
      made.push(m);
    } else if (!(from instanceof BakedSurface)) {
      m = sun ? new OutdoorSurface(levels, sun.light, "unbaked") : new OutdoorSurface(levels);
      m.name = from.name;
      m.color = from.color.clone();
      m.map = from.map;
      m.roughness = from.roughness;
      m.metalness = from.metalness;
      m.side = from.side;
      made.push(m);
    }
    if (is("BalconyPlaster") && m.map) dressPlaster(m, m.map, clouds);
    if (is("BalconyStone") && m.map) dressStone(m, m.map, clouds);
    if (is("BalconyWood")) dressWood(m);
    if (from instanceof BakedSurface) {
      const at = positionWorld;
      const live = candleLight(levels, at, normalWorld)
        .add(moonlight(levels, at, normalWorld))
        .add(rowOn(levels, at, normalWorld))
        .add(dragonLightAt(at, normalWorld))
        .add(tinyDoorLightAt(at, normalWorld));
      m.emissiveNode = vec4((m.colorNode ?? materialColor) as unknown as Node<"vec4">).rgb.mul(live);
    }
    if (is("BalconyStone")) {
      // The lamp of our house beside the balcony grazes the pier next to it. The bake knows only the balcony's own.
      const lamp = vec3(1, 0.64, 0.34).mul(lampOn(positionWorld, normalWorldGeometry, vec3(...SCONCE), SCONCE_WATTS, 0.3)).mul(step(3, positionWorld.x)).mul(levels.night);
      const lit = (m.colorNode as Node<"vec4">).rgb.mul(lamp);
      m.emissiveNode = m.emissiveNode ? (m.emissiveNode as V3).add(lit) : lit;
      dressFloor(m, levels);
    }
    if (is("BalconySteel")) dressSteel(m, levels);
    m.needsUpdate = true;
    done.set(from, m);
    o.material = m;
  });
  return () => {
    for (const m of made) m.dispose();
    sun?.free();
  };
}
