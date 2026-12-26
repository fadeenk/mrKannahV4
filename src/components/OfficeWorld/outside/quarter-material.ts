import { MeshBasicNodeMaterial, type Node } from "three/webgpu";
import {
  abs,
  atan,
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  dFdx,
  dFdy,
  dot,
  float,
  Fn,
  If,
  length,
  log2,
  max,
  min,
  mix,
  modelWorldMatrix,
  positionLocal,
  positionWorld,
  smoothstep,
  step,
  texture,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import type { WebGPURenderer } from "three/webgpu";
import type { Levels } from "../render/levels";
import { branch } from "./branches";
import { airTo } from "./city-light";
import { STREET_Y } from "./layout.ts";
import { dayOn, nightOn, reachOf, type QuarterShade } from "./quarter-light";
import { drawOpening } from "./quarter-openings";
import { clear, type Look, type Pixel } from "./quarter-pixel";
import { drawPlain, drawTiles, drawEave, drawWater } from "./quarter-surfaces";
import { QUARTER_DRAWS, SURFACE, type Surface } from "./quarter-writer.ts";
import { hash2 } from "./rooms";
import { hazeColor } from "./sky";
import { ground, spot } from "./streets";
import { weatherOf } from "./weather";
import { roadMirror } from "./wet-road";

type V3 = Node<"vec3">;

/** The air by day over the end of the valley, close to the tone at the foot of the mountains. */
const DUST = vec3(0.59, 0.565, 0.6);

/**
 * How far one step of `lift` moves a face toward the viewer, as a share of the depth. It keeps flat things in front
 * of the wall or the ground that they lie on, however far away.
 */
const LIFT = 5e-9;
/** The same for a reversed depth: a share of the depth itself, which is 0.1 mm at 50 m. */
const LIFT_REVERSED = 2e-6;

/** The material of the solid things in the quarter that have one of these `surfaces`. */
function solidMaterial(levels: Levels, shade: QuarterShade, renderer: WebGPURenderer, surfaces: readonly Surface[]): MeshBasicNodeMaterial {
  const { clouds } = shade;
  const weather = weatherOf(levels);
  const { clock, wet } = weather;
  const { night } = levels;

  const m = new MeshBasicNodeMaterial();
  m.name = "City";
  const infoOf = attribute<"vec4">("info", "vec4");
  const normalOf = attribute<"vec4">("normal", "vec4");
  const cellOf = attribute<"vec2">("cell", "vec2");
  const isCarpet = step(SURFACE.carpet - 0.5, infoOf.x);
  // The upper edge of the far band follows the eye, so that it always ends a little under the horizon.
  m.positionNode = Fn(() => {
    const raised = mix(positionLocal.y, cameraPosition.y.sub(0.25), isCarpet.mul(cellOf.y));
    return vec3(positionLocal.x, raised, positionLocal.z);
  })();
  // A backend whose depth runs from -1 to 1 needs twice the step.
  const isWebGPU = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend === true;
  m.vertexNode = Fn(() => {
    const clip = cameraProjectionMatrix.mul(cameraViewMatrix).mul(modelWorldMatrix).mul(vec4(positionLocal, 1)).toVar();
    const lift = normalOf.w.mul(127);
    if (renderer.reversedDepthBuffer) clip.z.addAssign(lift.mul(LIFT_REVERSED).mul(clip.z));
    else clip.z.subAssign(lift.mul(isWebGPU ? LIFT : LIFT * 2).mul(clip.w));
    return clip;
  })();

  const flat = <T extends "vec3" | "vec4">(node: Node<T>): Node<T> => (varying(node) as unknown as { setInterpolation(kind: string): Node<T> }).setInterpolation("flat");
  const info4 = flat(infoOf);
  const tone4 = flat(attribute<"vec4">("tone", "vec4"));
  const pane4 = flat(attribute<"vec4">("pane", "vec4"));
  const side = flat(normalOf.xyz as unknown as Node<"vec3">);

  m.fragmentNode = Fn(() => {
    const kind = info4.x.toVar();
    const n = side.normalize().toVar();
    const p = cellOf.toVar();
    const at = positionWorld.toVar();
    const away = at.sub(cameraPosition).toVar();
    const distance = away.length().toVar();
    const ray = away.div(distance).toVar();
    const high = at.y.sub(STREET_Y).max(0).toVar();

    // All slopes are taken here, and all depths compared, before the shader branches.
    const w = max(abs(dFdx(p)).add(abs(dFdy(p))), 1e-3).toVar();
    const pixel = abs(dFdx(at.xz)).add(abs(dFdy(at.xz))).add(0.01).toVar();
    const along = at.x.add(at.z).toVar();
    const upright = vec2(along.mul(0.061).add(info4.y.mul(7)), at.y.mul(0.05));
    const stain = texture(clouds, mix(upright, at.xz.mul(0.083), step(0.7, n.y))).toVar();
    const mist = texture(clouds, vec2(along.mul(0.0016).add(clock.mul(0.0012)), at.y.mul(0.0052))).r.toVar();
    const reach = reachOf(levels, shade, at, n, high);

    const look: Look = {
      albedo: tone4.rgb.mul(tone4.rgb).toVar(),
      normal: n.toVar(),
      dim: float(1).toVar(),
      sunny: float(1).toVar(),
      gloss: float(0).toVar(),
      atNight: vec3(0).toVar(),
      byDay: vec3(0).toVar(),
    };
    const streetLamps = float(1).toVar();
    const dust = float(0).toVar();
    const px: Pixel = { levels, shade, p, w, at, n, ray, high, code: info4.w, seed: info4.y, extra: tone4.a, pane: pane4, stain, open: reach.open };
    branch(kind, surfaces, {
      [SURFACE.wall]: () => {
        const { albedo, dim } = look;
        // Under a roof edge it is darker, rain leaves streaks, and the soil splashes up at the foot.
        dim.assign(mix(0.62, 1, smoothstep(0, 1.1, info4.z.sub(p.y).add(step(info4.z, 0.01).mul(9)))));
        albedo.mulAssign(stain.g.mul(0.22).add(stain.a.mul(0.1)).add(0.84));
        albedo.assign(mix(albedo.mul(vec3(0.72, 0.64, 0.56)), albedo, smoothstep(-0.05, 0.55, p.y.add(stain.r.mul(0.4)).sub(0.12))));
        // The moulding between two floors catches light on its upper edge and throws a line of shade.
        const band = info4.w.mul(clear(0.22, w.y));
        dim.mulAssign(mix(1, mix(0.7, 1.12, smoothstep(2.8, 2.98, p.y)), band));
      },
      [SURFACE.opening]: () => drawOpening(px, look),
      [SURFACE.tiles]: () => drawTiles(px, look),
      [SURFACE.eave]: () => drawEave(px, look),
      [SURFACE.plain]: () => drawPlain(px, look),
      [SURFACE.ground]: () => {
        const { color, dry, light, asphalt } = ground(at.xz, pixel, weather, clouds);
        look.albedo.assign(mix(dry, color, night));
        look.atNight.assign(light.add(roadMirror(levels, { at, ray, asphalt, clouds, weather })));
        streetLamps.assign(0);
      },
      [SURFACE.water]: () => drawWater(px, look),
      [SURFACE.lamp]: () => {
        look.atNight.assign(look.albedo.mul(mix(2.6, 6.5, smoothstep(0.55, 1, tone4.a))));
        look.albedo.assign(look.albedo.mul(0.3).add(0.25));
      },
      [SURFACE.carpet]: () => {
        // The far valley: where the view ray meets the ground beyond the last street.
        const down = max(ray.y.negate(), 1e-4);
        const far = min(cameraPosition.y.sub(STREET_Y).div(down), 9000).toVar();
        const there = cameraPosition.xz.add(ray.xz.mul(far)).toVar();
        // The air of the far valley is dusty, not blue, so the haze takes only a part of it; at its end the haze takes all.
        distance.assign(min(far.mul(0.8), 1300).add(smoothstep(2200, 8000, far).mul(9000)));
        dust.assign(smoothstep(250, 4500, far).mul(night.oneMinus()));
        const turn = atan(there.x, there.y).toVar();
        const deep = log2(length(there)).toVar();
        /** Lights in a net of cells, one in some of them. A cell is as wide as `size` degrees or so, and never smaller than its light. */
        const lights = (across: number, along_: number, shift: number): V3 => {
          const place = vec2(turn.mul(across), deep.mul(along_)).add(shift).toVar();
          const wide = max(abs(dFdx(place)).add(abs(dFdy(place))).mul(0.6), 0.01).toVar();
          // Each row starts at a place of its own, or the lights stand in columns.
          place.x.addAssign(hash2(vec2(place.y.floor(), across)).mul(31));
          const own = hash2(place.floor()).toVar();
          const other = hash2(place.floor().add(71)).toVar();
          const off = place.fract().sub(vec2(own.mul(0.3).add(0.35), other.mul(0.3).add(0.35))).toVar();
          // What reaches the edge of its cell is cut away softly.
          const inCell = smoothstep(0.5, 0.36, abs(place.fract().sub(0.5)).x).mul(smoothstep(0.5, 0.36, abs(place.fract().sub(0.5)).y));
          const warm = mix(vec3(1, 0.5, 0.18), vec3(1, 0.8, 0.58), step(0.7, own));
          return warm.mul(spot(off.x, off.y, 0.1, wide)).mul(step(0.42, other)).mul(inCell).mul(other.sub(0.42).max(0).pow(3).mul(16).add(0.7));
        };
        // Roofs, trees and bare ground in soft patches along the valley.
        const patch = texture(clouds, vec2(turn.mul(5.5), deep.mul(1.7))).toVar();
        const streak = texture(clouds, vec2(turn.mul(17), deep.mul(2.6))).toVar();
        const roofs = mix(vec3(0.17, 0.175, 0.1), vec3(0.46, 0.33, 0.25), smoothstep(0.35, 0.65, streak.g));
        const plain = mix(vec3(0.34, 0.275, 0.21), vec3(0.28, 0.25, 0.185), patch.g);
        look.albedo.assign(mix(plain, roofs, smoothstep(2800, 500, far).mul(patch.a.mul(0.5).add(0.3))).mul(0.8));
        look.byDay.assign(vec3(0.3, 0.25, 0.22).mul(smoothstep(500, 3600, far)));
        look.albedo.mulAssign(smoothstep(4200, 900, far).mul(0.75).add(0.25));
        // Parks, washes and empty desert leave dark patches between the lights.
        const settled = smoothstep(0.36, 0.56, patch.r).mul(0.85).add(0.15);
        look.atNight.assign(lights(120, 7, 0).add(lights(210, 11, 0.37).mul(0.7)).mul(settled).add(vec3(0.02, 0.012, 0.006)));
        look.normal.assign(vec3(0, 1, 0));
        streetLamps.assign(0);
        // The map of the city ends before this band: its edge would throw a shade over the valley.
        reach.inSun.assign(0.9);
        reach.open.assign(1);
      },
    });

    const color = vec3(0).toVar();
    const { albedo, normal, dim, sunny, gloss, atNight, byDay } = look;
    If(night.greaterThan(0.001), () => {
      const wetness = wet.mul(gloss).toVar();
      const light = nightOn(levels, reach, at, normal, high, streetLamps).toVar();
      // Wet things are darker, and mirror the sky and the lamps.
      const bounce = ray.reflect(normal).toVar();
      const slant = float(1).sub(abs(dot(ray, normal))).max(0).pow(3).mul(0.75).add(0.12);
      const sheen = hazeColor(levels, vec3(bounce.x, abs(bounce.y), bounce.z)).mul(reach.open).add(reach.streets.add(reach.homes).mul(0.12)).mul(slant).mul(wetness);
      color.addAssign(albedo.mul(mix(1, 0.72, wetness)).mul(light).mul(dim).add(sheen).add(atNight).mul(night));
    });
    If(night.lessThan(0.999), () => {
      color.addAssign(albedo.mul(dayOn(reach, normal, sunny)).mul(dim).add(byDay).mul(float(1).sub(night)));
    });

    const { haze, fog, glare } = airTo(levels, ray, distance, high, mist);
    return vec4(mix(color, mix(haze, DUST, dust), fog).mul(glare), 1);
  })();
  return m;
}

/** The materials of everything solid in the quarter, one for each of its draws. */
export const quarterMaterials = (levels: Levels, shade: QuarterShade, renderer: WebGPURenderer): MeshBasicNodeMaterial[] =>
  QUARTER_DRAWS.map((surfaces) => solidMaterial(levels, shade, renderer, surfaces));
