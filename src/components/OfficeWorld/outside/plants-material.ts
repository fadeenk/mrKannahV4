import { DoubleSide } from "three";
import { MeshBasicNodeMaterial, type Node } from "three/webgpu";
import {
  abs,
  atan,
  attribute,
  cameraPosition,
  cos,
  dFdx,
  dFdy,
  Discard,
  dot,
  exp,
  float,
  Fn,
  fract,
  If,
  length,
  max,
  min,
  mix,
  positionLocal,
  positionWorld,
  sin,
  smoothstep,
  step,
  texture,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import type { Levels } from "../render/levels";
import { airTo, SUNLIGHT } from "./city-light";
import { STREET_Y } from "./layout.ts";
import { GROWTH } from "./plants.ts";
import { clear } from "./quarter-pixel";
import { dayOn, nightOn, reachOf, TO_CITY_SUN, type QuarterShade } from "./quarter-light";
import { hash2 } from "./rooms";
import { weatherOf } from "./weather";

type F = Node<"float">;

/** Metres that the tip of a leaf swings in dry air, and how much more in the rain. */
const SWING = { dry: 0.07, wet: 0.09 } as const;
/** Leaves across a tuft. */
const LEAVES = 4;
/** The camera flies this far, metres, and a little more, behind the drone. */
const LEAVES_OPEN = 0.5;
/** Light of a lamp in the ground at the foot of a plant. */
const FOOT_LAMP = vec3(1, 0.66, 0.34);

/** Palms, trees, shrubs, cactus and rocks: one draw. Near leaves move softly in the wind. */
export function plantsMaterial(levels: Levels, shade: QuarterShade): MeshBasicNodeMaterial {
  const { clouds } = shade;
  const { clock, rain, wet } = weatherOf(levels);
  const { night } = levels;
  const m = new MeshBasicNodeMaterial({ side: DoubleSide });
  m.name = "Plants";
  // The edges of leaves become shares of a pixel. Without several samples per pixel the tufts stay whole.
  m.alphaToCoverage = true;
  const normalOf = attribute<"vec4">("normal", "vec4");
  const markOf = attribute<"vec4">("mark", "vec4");

  m.positionNode = Fn(() => {
    const p = positionLocal.toVar();
    const near = smoothstep(150, 90, p.z);
    const own = markOf.y.mul(43).add(p.x.mul(0.35)).add(p.z.mul(0.27));
    const gust = sin(clock.mul(0.37).add(p.x.mul(0.03)).add(p.z.mul(0.05))).mul(0.35).add(0.75);
    const swing = normalOf.w.mul(near).mul(gust).mul(mix(SWING.dry, SWING.dry + SWING.wet, rain));
    const way = vec3(sin(clock.mul(1.55).add(own)), sin(clock.mul(2.05).add(own.mul(1.7))).mul(0.6), sin(clock.mul(1.2).add(own.mul(1.3))));
    return p.add(way.mul(swing));
  })();

  m.fragmentNode = Fn(() => {
    const n = normalOf.xyz.normalize().toVar();
    const tone = attribute<"vec4">("tone", "vec4").toVar();
    const mark = markOf.toVar();
    const growth = mark.x.mul(255 / 60).add(0.5).floor().toVar();
    const at = positionWorld.toVar();
    const away = at.sub(cameraPosition).toVar();
    const distance = away.length().toVar();
    const ray = away.div(distance).toVar();
    const high = at.y.sub(STREET_Y).max(0).toVar();
    const wide = max(abs(dFdx(at.y)).add(abs(dFdy(at.y))), abs(dFdx(at.x)).add(abs(dFdy(at.x)))).toVar();
    const turn = atan(n.z, n.x).mul(14 / (Math.PI * 2)).toVar();
    const turnWide = abs(dFdx(turn)).add(abs(dFdy(turn))).toVar();
    const flank = texture(clouds, vec2(at.x.add(at.z).mul(0.31), at.y.mul(0.31))).toVar();
    const mist = texture(clouds, vec2(at.x.add(at.z).mul(0.0016).add(clock.mul(0.0012)), at.y.mul(0.0052))).r.toVar();
    const isLeaf = step(growth, GROWTH.leaf + 0.5).toVar();
    const leaf = attribute<"vec4">("leaf", "vec4").toVar();
    const onLeaf = leaf.xy.mul(2).sub(1).toVar();
    const leafWide = max(abs(dFdx(onLeaf)).add(abs(dFdy(onLeaf))).length(), 1e-3).toVar();
    const reach = reachOf(levels, shade, at, n, high, 2.5);

    const albedo = tone.rgb.mul(tone.rgb).mul(mark.z).toVar();
    If(isLeaf.greaterThan(0.5), () => {
      albedo.mulAssign(flank.g.mul(0.5).add(0.78));
    })
      .ElseIf(growth.lessThan(GROWTH.bark + 0.5), () => {
        // Rings where old leaves sat.
        const ring = fract(at.y.div(0.19).add(mark.y.mul(9))).toVar();
        const rings = smoothstep(0, 0.3, ring).mul(smoothstep(1.02, 0.86, ring)).mul(0.5).add(0.62);
        albedo.mulAssign(mix(0.94, rings, clear(0.19, wide)).mul(flank.g.mul(0.4).add(0.8)));
      })
      .ElseIf(growth.lessThan(GROWTH.ribs + 0.5), () => {
        const rib = sin(turn.mul(Math.PI * 2)).mul(0.5).add(0.5);
        albedo.mulAssign(mix(0.82, rib.mul(0.62).add(0.5), smoothstep(0.55, 0.25, turnWide)));
      })
      .Else(() => {
        albedo.mulAssign(flank.g.mul(0.6).add(0.68));
      });

    const color = vec3(0).toVar();
    If(night.greaterThan(0.001), () => {
      const light = nightOn(levels, reach, at, n, high);
      // A lamp in the ground shines up the trunk into the crown.
      const up = tone.a.mul(exp(high.mul(-0.12)).mul(1.15).add(0.1)).mul(mix(1, n.y.mul(-0.35).add(0.75), isLeaf));
      const sheen = isLeaf.mul(wet).mul(0.012);
      color.addAssign(albedo.mul(light.add(FOOT_LAMP.mul(up))).add(reach.open.mul(sheen).mul(vec3(0.5, 0.6, 0.9))).mul(night));
    });
    If(night.lessThan(0.999), () => {
      // Sun shines through leaves: the side turned away from it glows yellow-green.
      const through = max(dot(n, TO_CITY_SUN).negate(), 0).mul(0.5).add(0.16).mul(isLeaf) as F;
      const lit = dayOn(reach, n).add(SUNLIGHT.mul(vec3(0.86, 1, 0.5)).mul(through).mul(reach.inSun).mul(0.55));
      color.addAssign(albedo.mul(lit).mul(float(1).sub(night)));
    });

    // The camera behind the drone passes through crowns: leaves right before it would cover the picture.
    Discard(distance.lessThan(LEAVES_OPEN));
    const { haze, fog, glare } = airTo(levels, ray, distance, high, mist);
    // A tuft is a star of leaves around its middle: broad ones, or many thin feathers.
    const cut = leaf.z.mul(2.55).round().toVar();
    const isFeather = step(1.5, cut).toVar();
    /** Metres of a tuft outside the leaf in its cell, in cells. Each leaf points its own way. */
    const spray = (shift: number): F => {
      const q = onLeaf.mul(LEAVES / 2).add(shift).toVar();
      const own = hash2(q.floor().add(mark.y.mul(255).floor().mul(3)).add(shift)).toVar();
      const turn_ = own.mul(6.283);
      const f = q.fract().sub(0.5).add(vec2(fract(own.mul(17)), fract(own.mul(31))).sub(0.5).mul(0.42)).toVar();
      const r = vec2(f.x.mul(cos(turn_)).add(f.y.mul(sin(turn_))), f.y.mul(cos(turn_)).sub(f.x.mul(sin(turn_)))).toVar();
      return length(r.div(vec2(0.56, mix(0.3, 0.17, isFeather)))).sub(fract(own.mul(7)).mul(0.35).add(0.75)).mul(mix(0.3, 0.17, isFeather));
    };
    const outside = max(min(spray(0), spray(0.5)), onLeaf.length().sub(1).mul(LEAVES / 2)).toVar();
    const cellWide = leafWide.mul(LEAVES / 2).toVar();
    const inLeaf = float(0.5).sub(outside.div(cellWide)).clamp(0, 1);
    // Leaves that get thinner than a pixel become a veil that is dense in the middle of the tuft.
    const veil = mix(0.92, 0.8, isFeather).mul(smoothstep(1, 0.55, onLeaf.length()));
    const alpha = mix(1, mix(inLeaf, veil, smoothstep(mix(0.24, 0.12, isFeather), mix(0.6, 0.34, isFeather), cellWide)), step(0.5, cut));
    return vec4(mix(color, haze, fog).mul(glare), alpha);
  })();
  return m;
}
