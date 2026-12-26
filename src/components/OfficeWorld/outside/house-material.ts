import { DoubleSide, type Texture } from "three";
import type { MeshStandardNodeMaterial, Node, TextureNode } from "three/webgpu";
import {
  abs,
  attribute,
  cameraPosition,
  cameraViewMatrix,
  clamp,
  dFdx,
  dFdy,
  Discard,
  float,
  floor,
  Fn,
  fract,
  If,
  length,
  max,
  mix,
  normalViewGeometry,
  normalWorldGeometry,
  positionGeometry,
  positionLocal,
  positionView,
  positionWorld,
  sign,
  sin,
  smoothstep,
  step,
  texture,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import type { Levels } from "../render/levels";
import { pixelAt } from "../render/pixel-size";
import { OutdoorSurface } from "./balcony-light";
import { houseLight, pastSun, wetLamps, type HouseShade } from "./house-light";
import { housePane } from "./house-panes";
import { laths, onWall, pixelOn, PLASTER_TILE, plasterHeight, plasterSkin, plasterTone, relief, stoneHeight, stoneSkin, stoneSlab, stoneUv } from "./house-skin";
import { PART, SEEDS } from "./house-writer.ts";
import { STREET_Y } from "./layout.ts";
import { covered, hash2 } from "./rooms";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V3 = Node<"vec3">;

export type HouseMaterial = { material: MeshStandardNodeMaterial; plaster: TextureNode[]; stone: TextureNode[] };

/** The one material of our house: plaster, stone, bronze, wood, glass, lamps and plants. */
export function houseMaterial(levels: Levels, shade: HouseShade, clouds: Texture, stand: { plaster: Texture; stone: Texture }): HouseMaterial {
  const { wet, clock } = weatherOf(levels);
  const info = attribute<"vec3">("info", "vec3");
  const tone = attribute<"vec4">("tone", "vec4");
  const cell = attribute<"vec2">("cell", "vec2");
  const lamp = attribute<"vec4">("lamp", "vec4");
  const is = (part: number): F => step(abs(info.x.sub(part)), 0.5);
  const seed = floor(info.y.mul(SEEDS).add(0.5)).div(SEEDS);
  const use = info.z;
  const at = positionWorld;
  const n = normalWorldGeometry;

  const uv = onWall(at, n);
  const pixel = pixelOn(uv);
  const slab = stoneSlab(uv, pixel);
  const plaster = texture(stand.plaster, uv.div(PLASTER_TILE));
  const stone = texture(stand.stone, stoneUv(uv, slab.x));
  const [isStucco, isStone, isPane, isLeaves, isFrond] = [is(PART.stucco), is(PART.stone), is(PART.pane), is(PART.leaves), is(PART.frond)];
  const isLine = is(PART.line);
  const isPlain = is(PART.plain).add(isLine);
  const isPaving = is(PART.paving);
  const isWater = is(PART.water);
  const gravel = isPaving.mul(step(0.5, use));

  const m: MeshStandardNodeMaterial = new OutdoorSurface(levels, houseLight(levels, shade, at, n, lamp, tone.a.mul(isPane.oneMinus())), "house");
  m.name = "House";
  m.side = DoubleSide;
  // Leaves and thin rails become shares of a pixel, so that they stand still while the drone flies.
  m.alphaToCoverage = true;

  // A line never gets thinner than a pixel and a half: it lets through what it is too thin for.
  const thin = vec3(cell, use).mul(isLine);
  const half = abs(thin);
  const grown = max(half, step(1e-4, half).mul(pixelAt(positionGeometry.distance(cameraPosition)).mul(0.75)));
  m.positionNode = positionLocal.add(sign(thin).mul(grown.sub(half)));
  const solid = varying(mix(1, half.dot(vec3(1)).div(grown.dot(vec3(1)).max(1e-4)), isLine)) as unknown as F;

  const wave = Fn(() => {
    const p = at.xz.mul(0.8);
    const a = texture(clouds, p.add(vec2(clock.mul(0.013), clock.mul(0.009)))).rg;
    const b = texture(clouds, p.mul(2.3).sub(vec2(clock.mul(0.011), clock.mul(0.017)))).gr;
    return a.add(b).sub(1).mul(0.05);
  })();
  m.normalNode = Fn(() => {
    const height = plasterHeight(plaster.rgb).mul(isStucco).add(stoneHeight(stone.rgb, slab).mul(isStone));
    const bumpy = relief(positionView, normalViewGeometry, height);
    const ripple = cameraViewMatrix.mul(vec4(wave.x, 1, wave.y, 0)).xyz.normalize();
    return mix(bumpy, ripple, isWater);
  })();

  const puddle = texture(clouds, at.xz.mul(0.21)).toVar();
  // Under a ceiling the rain reaches the floor only an arm's length before the edge; the lamp hangs behind that.
  const covers = step(0.5, lamp.w).mul(step(0.05, tone.a));
  const reached = mix(1, smoothstep(0.1, 0.5, at.z.sub(lamp.z).add(puddle.a.sub(0.5).mul(0.5))), covers);
  const soaked = smoothstep(0.7, 0.95, n.y).mul(wet).mul(levels.night).mul(smoothstep(0.35, 0.65, puddle.r).mul(0.6).add(0.4)).mul(reached).toVar();

  m.colorNode = Fn(() => {
    const own = tone.rgb.mul(tone.rgb).toVar();
    // Under the blue moon red clay would turn to pink; an eye in the dark sees it brown.
    const red = clamp(own.r.div(own.g.max(0.01)).sub(1.25).mul(2), 0, 1).mul(isStucco).mul(levels.night);
    own.mulAssign(mix(vec3(1), vec3(0.87, 1.04, 0.86), red));
    const high = at.y.sub(STREET_Y).max(0);
    const cloudy = plasterTone(clouds, uv, high).toVar();
    const wall = plasterSkin(own, plaster.rgb, cloudy);
    const masonry = own.mul(stoneSkin(stone.rgb, slab, cloudy));

    // Slabs on the ground, and gravel in the beds and on the roofs.
    const at60 = at.xz.div(0.6);
    const joint = covered(at60.x, float(0.008), float(0.992), pixel.div(0.6)).mul(covered(at60.y, float(0.008), float(0.992), pixel.div(0.6))).clamp(0, 1);
    const floorTone = hash2(floor(at60)).mul(0.13).add(0.9).mul(texture(clouds, at.xz.mul(0.37)).a.mul(0.2).add(0.9));
    const pebble = smoothstep(0.3, 0.7, texture(clouds, at.xz.mul(4.3)).a).mul(0.55).add(texture(clouds, at.zx.mul(7.1).add(0.3)).a.mul(0.5)).add(0.44);
    const stones = mix(pebble, 0.97, smoothstep(0.012, 0.04, pixel)).mul(texture(clouds, at.xz.mul(0.13)).g.mul(0.4).add(0.8));
    const ground = own.mul(mix(joint.mul(0.55).add(0.45).mul(floorTone), stones, step(0.5, use)));

    const lying = step(0.5, use).mul(step(use, 1.5));
    const across = mix(mix(at.x, at.z, step(0.6, abs(n.x))), at.y, lying);
    const lath = laths(across, 0.11, 0.17, pixel).toVar();
    const vein = texture(clouds, mix(vec2(across.mul(3.1), at.y.mul(0.23)), vec2(at.z.mul(0.23), across.mul(3.1)), step(1.5, use)).add(lath.y.mul(3))).g;
    const wood = own.mul(lath.y.mul(0.5).add(0.72)).mul(vein.mul(0.6).add(0.7)).mul(lath.z).mul(mix(0.1, 1, lath.x));

    const color = own.mul(texture(clouds, uv.mul(0.9)).a.mul(0.12).add(0.94)).toVar();
    color.assign(mix(color, wall, isStucco));
    color.assign(mix(color, masonry, isStone));
    color.assign(mix(color, ground, isPaving));
    color.assign(mix(color, wood, is(PART.slats)));

    // Leaves are cut out of their sheets. Where they are smaller than a pixel, a sheet keeps their share and mean colour.
    const lean = vec2(cell.x.sub(0.5).mul(cell.y.mul(0.7).add(0.75)), cell.y);
    const q = vec2(lean.x.mul(8).add(floor(lean.y.mul(13)).mul(0.5)), lean.y.mul(13)).add(seed.mul(20)).toVar();
    const flat = vec2(lean.x.mul(8), lean.y.mul(13)).toVar();
    const wide = length(abs(dFdx(flat)).add(abs(dFdy(flat)))).toVar();
    const lost = smoothstep(0.45, 1.1, wide).toVar();
    const h = hash2(floor(q)).toVar();
    const l = fract(q).sub(0.5).add(vec2(h.sub(0.5), fract(h.mul(7)).sub(0.5)).mul(0.3)).toVar();
    const turn = vec2(l.x.add(l.y.mul(h.sub(0.5).mul(2.4))), l.y.sub(l.x.mul(h.sub(0.5))));
    const round = float(1).sub(lean.x.mul(1.75).abs().pow(3)).sub(lean.y.sub(0.45).mul(1.5).abs().pow(4));
    const rim = wide.mul(0.5).clamp(0.04, 0.3);
    const oneLeaf = smoothstep(rim.add(0.41), float(0.41).sub(rim), vec2(turn.x.mul(1.35), turn.y.mul(0.85)).length()).mul(step(h.mul(0.6), round));
    const blade = mix(oneLeaf, round.div(0.6).clamp(0, 1).mul(0.62), lost);
    color.assign(mix(color, own.mul(mix(h, 0.5, lost).mul(0.8).add(0.55)).mul(cell.y.mul(0.5).add(0.6)), isLeaves));
    // Leaflets of a palm frond stand in a row along its rib.
    const teeth = cell.y.mul(19).add(cell.x.mul(1.6)).toVar();
    const tooth = abs(dFdx(teeth)).add(abs(dFdy(teeth))).toVar();
    const full = mix(0.62, 0.34, cell.x);
    const merged = smoothstep(0.35, 0.9, tooth).toVar();
    const comb = fract(teeth);
    const edge = tooth.mul(0.5).max(0.01);
    const oneTooth = smoothstep(full.add(edge), full.sub(edge), comb).mul(smoothstep(0, edge.mul(2), comb));
    const leaflet = mix(oneTooth, full, merged).max(step(cell.x, 0.1));
    color.assign(mix(color, own.mul(mix(hash2(vec2(floor(teeth), seed.mul(90))), 0.5, merged).mul(0.5).add(0.7)), isFrond));
    // Thick leaves are dark at their foot and pale at their edge; a palm's trunk has rings.
    const isBlade = is(PART.blade);
    const succulent = own.mul(cell.y.mul(0.7).add(0.5)).mul(mix(1, 1.35, smoothstep(0.7, 1, cell.x))).add(vec3(0.05, 0.045, 0.02).mul(step(0.9, cell.y)));
    const ring = fract(cell.y.mul(5.5).add(sin(cell.x.mul(2.1)).mul(0.12)));
    const trunk = own.mul(smoothstep(0, 0.5, ring).mul(0.5).add(0.55));
    color.assign(mix(color, mix(succulent, trunk, step(0.5, use)), isBlade));

    color.mulAssign(mix(1, 0.55, soaked.mul(max(isPaving, isStone))));
    color.mulAssign(float(1).sub(max(isPane, is(PART.lamp))));
    const share = mix(mix(solid, blade, isLeaves), leaflet, isFrond).toVar();
    Discard(share.lessThan(0.1));
    return vec4(color, share);
  })();

  const cloth = smoothstep(0.1, 0.3, tone.rgb.dot(vec3(0.33)));
  const dry = mix(mix(mix(float(0.88), 0.62, isStone), mix(0.36, 0.85, cloth), isPlain), 0.6, isPaving.sub(gravel));
  m.roughnessNode = mix(mix(mix(dry, 1, max(max(isPane, isLeaves), max(isFrond, gravel))), 0.16, soaked.mul(isPaving)), 0.04, isWater);
  m.metalnessNode = float(0);

  m.emissiveNode = Fn(() => {
    const out = vec3(0).toVar();
    If(isPane.greaterThan(0.5), () => {
      out.assign(housePane({ levels, seed, use, normal: n, sunny: pastSun(shade, at, n).mul(n.z.max(0)) }));
    }).ElseIf(is(PART.lamp).greaterThan(0.5), () => {
      out.assign(tone.rgb.mul(tone.rgb).mul(use).mul(mix(0.35, 4.2, levels.night)).add(0.04));
    }).ElseIf(isWater.mul(use).greaterThan(0.5), () => {
      // A pool has its lamps under the water.
      out.assign(tone.rgb.mul(tone.rgb).mul(levels.night).mul(0.7));
    }).ElseIf(is(PART.slats).greaterThan(0.5).and(lamp.w.greaterThan(0.5)).and(use.lessThan(0.5)), () => {
      // A lit room behind a screen shows between its laths.
      const lath = laths(mix(at.x, at.z, step(0.6, abs(n.x))), 0.11, 0.17, pixel);
      out.assign(vec3(1, 0.62, 0.32).mul(lath.x.oneMinus()).mul(0.5).mul(levels.night));
    }).ElseIf(isPaving.mul(soaked).greaterThan(0.01), () => {
      const slope = texture(clouds, at.xz.mul(1.3)).rg.sub(0.5).mul(0.05).add(hash2(floor(at.xz.div(0.6))).sub(0.5).mul(0.02));
      out.assign(wetLamps(at, vec3(slope.x, 1, slope.y).normalize(), lamp, tone.a).mul(soaked));
    });
    return out as V3;
  })();

  return { material: m, plaster: [plaster], stone: [stone] };
}
