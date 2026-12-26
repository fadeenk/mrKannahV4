import { FramebufferTexture, MeshBasicNodeMaterial, type Node } from "three/webgpu";
import {
  clamp,
  dFdx,
  float,
  floor,
  Fn,
  fract,
  min,
  mix,
  positionWorld,
  screenUV,
  smoothstep,
  step,
  vec2,
  vec3,
  vec4,
  viewportTexture,
} from "three/tsl";
import type { Levels } from "../render/levels";
import { hash2 } from "./rooms";
import { rowInDrop } from "./strip-band";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V2 = Node<"vec2">;

const dropsOn = Fn(([p, pixel, chance, slide]: [V2, F, F, F]) => {
  const column = floor(p.x).toVar();
  const moved = vec2(p.x, p.y.add(slide.mul(hash2(vec2(column, 9)).mul(0.8).add(0.35)))).toVar();
  const cell = floor(moved).toVar();
  const h = hash2(cell).toVar();
  const middle = vec2(hash2(cell.add(17)), hash2(cell.add(43))).mul(0.5).add(0.25);
  const radius = h.mul(h).mul(0.2).add(0.07).toVar();
  const off = fract(moved).sub(middle).toVar();
  const d = off.mul(vec2(1.15, 0.85)).length().div(radius).toVar();
  const cover = smoothstep(1, 0.72, d).mul(step(hash2(cell.add(5)), chance)).mul(smoothstep(1, 2.4, radius.div(pixel)));
  return vec3(off.div(radius).mul(cover), cover);
});

export function rainGlass(levels: Levels): MeshBasicNodeMaterial {
  const { clock, wet, rain } = weatherOf(levels);
  const m = new MeshBasicNodeMaterial();
  m.name = "RainGlass";
  const city = new FramebufferTexture(1, 1);
  m.fragmentNode = Fn(() => {
    const p = positionWorld.xy;
    const reach = mix(1, 0.55, smoothstep(1.2, 2.3, p.y)).mul(wet);
    const pixel = dFdx(p).length().toVar();
    const still = dropsOn(p.mul(48), pixel.mul(48), reach.mul(0.5), float(0)).toVar();
    const small = dropsOn(p.mul(135).add(9), pixel.mul(135), reach.mul(0.36), float(0));
    const running = dropsOn(p.mul(vec2(34, 20)), pixel.mul(27), rain.mul(0.1), clock.mul(1.6));
    const drops = still.add(small.mul(0.8)).add(running.mul(1.2)).mul(levels.night).toVar();
    const cover = clamp(drops.z, 0, 1);
    const behind = viewportTexture(screenUV.sub(drops.xy.mul(0.035)).clamp(levels.seenFrom, levels.seenTo), null, city).rgb.toVar();
    behind.assign(mix(behind, min(behind, vec3(0.42)), cover));
    const rim = smoothstep(0.1, 0.9, drops.y.negate().add(0.2)).mul(cover);
    const lit = behind.mul(mix(1, 0.72, cover)).add(vec3(0.064, 0.056, 0.06).mul(rim)).add(levels.mint.mul(rim).mul(0.02)).add(rowInDrop(levels, positionWorld, drops.xy).mul(cover));
    return vec4(lit, 1);
  })();
  m.transparent = true;
  m.depthWrite = false;
  return m;
}
