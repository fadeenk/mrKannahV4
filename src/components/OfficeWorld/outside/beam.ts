import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, type Texture } from "three";
import { Mesh, MeshBasicNodeMaterial } from "three/webgpu";
import { attribute, cameraPosition, float, floor, Fn, max, mix, positionGeometry, positionWorld, sin, smoothstep, texture, varying, vec2, vec3, vec4 } from "three/tsl";
import type { Levels } from "../render/levels";
import { pixelAt } from "../render/pixel-size";
import { RAIL_EYE, standOf, STREET_Y } from "./layout.ts";
import { hash2 } from "./rooms";
import { ballMean, RADIUS } from "./sphere";
import { weatherOf } from "./weather";

export const BEAM_TOP = 325;
const SHEET = [9, 20] as const;
const CORE = [0.85, 3.7] as const;
const FOOT = 2.5;
const ROWS = 12;

const MIST = [RADIUS * 1.75, 25] as const;

function sheets(): BufferGeometry {
  const { x, z, high } = standOf("pyramid");
  const y0 = STREET_Y + high - FOOT;
  const g = new BufferGeometry();
  const [position, cell, index]: number[][] = [[], [], []];
  for (let i = 0; i <= ROWS; i++) {
    for (const side of [-1, 1]) {
      position.push(x, y0 + ((BEAM_TOP - y0) * i) / ROWS, z);
      cell.push(side, i / ROWS, 0);
    }
    if (i > 0) index.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2);
  }
  const ball = standOf("sphere");
  const [dx, dz] = [RAIL_EYE[0] - ball.x, RAIL_EYE[2] - ball.z];
  const near = (RADIUS + 1) / Math.hypot(dx, dz);
  const foot = position.length / 3;
  for (const up of [0, 1])
    for (const side of [-1, 1]) {
      position.push(ball.x + dx * near, STREET_Y + 0.5 + up * MIST[1], ball.z + dz * near);
      cell.push(side, up, 1);
    }
  index.push(foot, foot + 1, foot + 3, foot, foot + 3, foot + 2);
  g.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute("cell", new BufferAttribute(new Float32Array(cell), 3));
  g.setIndex(index);
  return g;
}

export function buildBeam(levels: Levels, clouds: Texture): Mesh {
  const { rain, clock } = weatherOf(levels);
  const cell = attribute<"vec3">("cell", "vec3");
  const m = new MeshBasicNodeMaterial();
  m.name = "Beam";
  m.side = DoubleSide;
  m.forceSinglePass = true;
  m.transparent = true;
  m.blending = AdditiveBlending;
  m.depthWrite = false;
  const beside = vec3(0, 1, 0).cross(cameraPosition.sub(positionGeometry)).normalize();
  const half = mix(mix(SHEET[0], SHEET[1], cell.y), MIST[0], cell.z);
  m.positionNode = positionGeometry.add(beside.mul(cell.x).mul(half));
  const metres = varying(cell.x.mul(half));

  m.fragmentNode = Fn(() => {
    const x = metres.toVar();
    const p = vec2(x.div(mix(mix(SHEET[0], SHEET[1], cell.y), MIST[0], cell.z)), cell.y).toVar();
    const rise = positionWorld.y.sub(STREET_Y).toVar();
    const pixel = pixelAt(positionWorld.sub(cameraPosition).length()).toVar();
    const over = rise.sub(standOf("pyramid").high).toVar();
    const core = max(mix(CORE[0], CORE[1], p.y).mul(smoothstep(-2, 9, over).mul(0.7).add(0.3)), pixel.mul(0.8)).toVar();
    const q = x.div(core).toVar();
    const across = q.mul(q).mul(-1.1).exp().add(q.mul(q).mul(-0.085).exp().mul(0.075).mul(smoothstep(0, 0.09, p.y))).toVar();
    const edge = float(1).sub(p.x.mul(p.x)).max(0);

    const air = texture(clouds, vec2(x.mul(0.004).add(clock.mul(0.0016)), rise.mul(0.0034).sub(clock.mul(0.0011)))).r.toVar();
    const falls = p.y.mul(-4.4).exp().mul(smoothstep(1, 0.45, p.y));
    const ceiling = air.sub(0.5).mul(0.34).add(p.y).toVar();
    const open = mix(1, smoothstep(0.62, 0.34, ceiling), rain);
    const inCloud = ceiling.sub(0.47).div(0.11).pow2().negate().exp().mul(x.div(8.5).pow2().negate().exp()).mul(rain).mul(0.1);
    const wet = mix(1, 1.3, rain);

    const grains = float(0).toVar();
    for (const [i, [wide, tall, speed]] of ([[2.3, 6.1, 0.8], [3.1, 9.7, 1.35]] as const).entries()) {
      const place = vec2(x.add(sin(clock.mul(0.21).add(rise.mul(0.07)).add(i)).mul(0.8)), rise.sub(clock.mul(speed))).toVar();
      const own = floor(place.div(vec2(wide, tall))).add(i * 31).toVar();
      const seat = vec2(hash2(own), hash2(own.add(7.3))).mul(0.6).add(0.2);
      const off = place.div(vec2(wide, tall)).fract().sub(seat).mul(vec2(wide, tall)).length();
      const size = max(float(0.32), pixel.mul(1.15)).toVar();
      const shine = sin(clock.mul(0.9).add(hash2(own.add(3.1)).mul(6.28))).mul(0.4).add(0.6);
      grains.addAssign(smoothstep(size, size.mul(0.2), off).mul(shine).mul(float(0.32).div(size).min(1).mul(0.6).add(0.4)));
    }
    const dust = grains.mul(q.mul(q).mul(-0.42).exp()).mul(smoothstep(0.012, 0.05, p.y)).mul(p.y.mul(-2.2).exp()).mul(smoothstep(0.75, 0.4, p.y)).mul(0.55);

    const light = across.mul(falls).mul(air.sub(0.5).mul(0.7).add(1)).mul(wet).mul(open).mul(2.3).mul(smoothstep(-FOOT, 1.2, over)).add(dust.mul(open)).add(inCloud);
    const beam = mix(vec3(0.16, 0.36, 1), vec3(0.72, 0.86, 1), smoothstep(0.12, 0.8, across.mul(falls)).max(dust.mul(1.6).clamp(0, 0.7))).mul(light).mul(edge);

    const haze = p.y.mul(-3.2).exp().mul(smoothstep(1, 0.55, p.y)).mul(edge.mul(edge));
    const mist = ballMean(levels).mul(haze).mul(air.sub(0.5).mul(0.5).add(1)).mul(mix(0.55, 0.95, rain));
    return vec4(mix(beam, mist, cell.z).mul(levels.night), 1);
  })();
  const mesh = new Mesh(sheets(), m);
  mesh.name = "Beam";
  mesh.renderOrder = 7;
  return mesh;
}
