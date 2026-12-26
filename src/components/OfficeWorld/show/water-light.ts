import { CustomBlending, DoubleSide, OneFactor, OneMinusSrcAlphaFactor } from "three";
import { MeshBasicNodeMaterial, type Node } from "three/webgpu";
import { cameraPosition, exp, float, max, mix, vec3, vec4 } from "three/tsl";
import { airTo, SUNLIGHT } from "../outside/city-light";
import { WATER_Y } from "../outside/lake-plan.ts";
import type { Levels } from "../render/levels";

type F = Node<"float">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

const ROW_GLOW = vec3(0.05, 0.047, 0.05);
const HIDES = { night: 0.66, day: 0.96 } as const;

export function litWater(levels: Levels, at: V3, lamp: V3, share: F, core: F, alpha: F): V4 {
  const away = at.sub(cameraPosition).toVar();
  const distance = away.length().toVar();
  const high = at.y.sub(WATER_Y).abs().toVar();
  const beam = exp(high.mul(-0.34)).mul(0.5).add(exp(high.mul(-0.032)).mul(0.46)).add(0.13);
  const bright = max(lamp.r, max(lamp.g, lamp.b));
  const pale = mix(lamp, vec3(bright), core.mul(0.45).add(0.18));
  const night = pale.mul(beam).add(ROW_GLOW);
  const day = SUNLIGHT.mul(0.26).add(vec3(0.36, 0.46, 0.6)).mul(core.mul(0.25).add(0.8));
  const { haze, fog, glare } = airTo(levels, away.div(distance), distance, high, float(0.5));
  const color = mix(mix(day, night, levels.night).mul(share), haze, fog).mul(glare);
  return vec4(color.mul(alpha), alpha.mul(mix(float(HIDES.day), float(HIDES.night), levels.night)));
}

export function waterMaterial(name: string): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial();
  m.name = name;
  m.side = DoubleSide;
  m.transparent = true;
  m.depthWrite = false;
  m.blending = CustomBlending;
  m.blendSrc = OneFactor;
  m.blendDst = OneMinusSrcAlphaFactor;
  return m;
}
