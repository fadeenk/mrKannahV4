import {
  Data3DTexture,
  LinearFilter,
  RedFormat,
  RepeatWrapping,
  UnsignedByteType,
  type SpotLight,
} from "three";
import type { Node } from "three/webgpu";
import {
  clamp,
  dot,
  exp,
  float,
  Fn,
  lightShadowMatrix,
  max,
  mix,
  smoothstep,
  step,
  texture,
  texture3D,
  uniform,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { ROOM, SUN_DIRECTION, TABLE_TOPS, WINDOW } from "@site/src/data/office-world";
import { nearer } from "./depth";
import { BEAM_INNER, BEAM_OUTER, type Levels } from "./levels";

type V3 = Node<"vec3">;
type F = Node<"float">;

const NOISE_SIZE = 32;

function noiseVolume(): Data3DTexture {
  const n = NOISE_SIZE;
  const layer = (cells: number, seed: number): ((x: number, y: number, z: number) => number) => {
    const at = (x: number, y: number, z: number): number => {
      const h = Math.sin((x % cells) * 127.1 + (y % cells) * 311.7 + (z % cells) * 74.7 + seed) * 43758.5453;
      return h - Math.floor(h);
    };
    const ease = (t: number): number => t * t * (3 - 2 * t);
    return (x, y, z) => {
      const [fx, fy, fz] = [x, y, z].map((v) => (v / n) * cells);
      const [ix, iy, iz] = [fx, fy, fz].map(Math.floor);
      const [tx, ty, tz] = [ease(fx - ix), ease(fy - iy), ease(fz - iz)];
      let sum = 0;
      for (let c = 0; c < 8; c++) {
        const [dx, dy, dz] = [c & 1, (c >> 1) & 1, (c >> 2) & 1];
        sum += at(ix + dx, iy + dy, iz + dz) * (dx ? tx : 1 - tx) * (dy ? ty : 1 - ty) * (dz ? tz : 1 - tz);
      }
      return sum;
    };
  };
  const [a, b, c] = [layer(4, 1), layer(8, 2), layer(16, 3)];
  const data = new Uint8Array(n ** 3);
  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++)
        data[x + n * (y + n * z)] = 255 * (a(x, y, z) * 0.55 + b(x, y, z) * 0.3 + c(x, y, z) * 0.15);
  const t = new Data3DTexture(data, n, n, n);
  t.format = RedFormat;
  t.type = UnsignedByteType;
  t.minFilter = t.magFilter = LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

export class AirLight {
  private readonly noise = noiseVolume();
  readonly lampReach = uniform(4);

  constructor(
    private readonly levels: Levels,
    private readonly lamp: SpotLight,
  ) {}

  private lampSees(point: V3): F {
    const map = this.lamp.shadow.map?.depthTexture;
    if (!map) return float(1);
    const at = lightShadowMatrix(this.lamp).mul(vec4(point, 1));
    const uvz = at.xyz.div(at.w).toVar();
    return texture(map, vec2(uvz.x, uvz.y.oneMinus()))
      .compare(nearer(uvz.z, 0.0004))
      .r;
  }

  readonly lampAt = (point: V3, shadows: boolean): F => {
    const { lampPosition, lampDirection, lampPower } = this.levels;
    const to = point.sub(lampPosition).toVar();
    const d = max(to.length(), 1e-3).toVar();
    const along = dot(to.div(d), lampDirection);
    const open = smoothstep(WINDOW.z, WINDOW.z + 1.5, lampPosition.z);
    const soft = smoothstep(Math.cos(BEAM_OUTER * 1.25), 1, along).pow2();
    const cone = mix(smoothstep(Math.cos(BEAM_OUTER), Math.cos(BEAM_INNER), along), soft.mul(0.7), open);
    const reach = clamp(float(1).sub(d.div(this.lampReach.mul(mix(1, 0.42, open)))), 0, 1);
    const falloff = reach.div(d.mul(d).add(d.mul(0.55)).add(0.035));
    const lit = cone.mul(falloff).mul(lampPower);
    return shadows ? lit.mul(this.lampSees(point)) : lit;
  };

  readonly windowAt = (point: V3): F => {
    const [dx, dy, dz] = SUN_DIRECTION;
    const back = float(WINDOW.z).sub(point.z).div(-dz).toVar();
    const x = point.x.sub(back.mul(dx));
    const y = point.y.sub(back.mul(dy));
    const soft = back.mul(0.012).add(0.006).toVar();
    const inside = (v: F, lo: number, hi: number): F =>
      smoothstep(soft.negate(), soft, v.sub(lo)).mul(smoothstep(soft.negate(), soft, float(hi).sub(v)));
    const middle = (WINDOW.x0 + WINDOW.x1) / 2;
    const post = float(1).sub(inside(x, middle - 0.035, middle + 0.035));
    const lit = inside(x, WINDOW.x0 + 0.05, WINDOW.x1 - 0.05)
      .mul(inside(y, WINDOW.y0 + 0.06, WINDOW.y1 - 0.06))
      .mul(post);
    return TABLE_TOPS.reduce((light, top) => {
      const up = float(top.y).sub(point.y).div(-dy).toVar();
      const over = inside(point.x.sub(up.mul(dx)), top.x0, top.x1).mul(inside(point.z.sub(up.mul(dz)), top.z0, top.z1));
      return light.mul(float(1).sub(step(0, up).mul(over)));
    }, lit);
  };

  readonly haze = (point: V3): F => {
    const t = this.levels.time;
    const p = point.mul(0.62).add(vec3(t.mul(0.011), t.mul(-0.007), t.mul(0.009)));
    const wisps = texture3D(this.noise, p.mul(3.7).add(t.mul(0.013))).level(float(0)).r;
    return texture3D(this.noise, p).level(float(0)).r.mul(0.62).add(wisps.mul(0.38)).mul(3.6).sub(0.8).clamp(0.25, 1.9);
  };

  shaftColor(): V3 {
    return mix(vec3(1, 0.84, 0.62).mul(0.5), vec3(0.42, 0.6, 1).mul(0.075), this.levels.night);
  }

  dispose(): void {
    this.noise.dispose();
  }
}

export const LAMP_HAZE = uniform(0.34);
export const SHAFT_HAZE = uniform(0.16);

type March = { cameraAt: V3; pixel: F; steps: number };

export function marchAir(air: AirLight, levels: Levels, { cameraAt, pixel, steps }: March) {
  return Fn(([end]: [V3]) => {
    const path = end.sub(cameraAt).toVar();
    const far = max(path.length(), 1e-3).toVar();
    const ray = path.div(far).toVar();

    const toLamp = levels.lampPosition.sub(cameraAt).toVar();
    const nearest = dot(toLamp, ray).toVar();
    const height = max(toLamp.sub(ray.mul(nearest)).length(), 0.004).toVar();
    const a0 = nearest.negate().div(height).atan().toVar();
    const a1 = far.sub(nearest).div(height).atan().toVar();
    const lampSum = float(0).toVar();
    for (let i = 0; i < steps; i++) {
      const u = pixel.add(i).div(steps);
      const s = mix(a0, a1, u).tan().mul(height).toVar();
      const p = cameraAt.add(ray.mul(nearest.add(s))).toVar();
      const weight = s.mul(s).add(height.mul(height)).mul(a1.sub(a0)).div(height).div(steps);
      lampSum.addAssign(air.lampAt(p, true).mul(air.haze(p)).mul(weight));
    }

    const inv = vec3(1).div(ray.add(vec3(1e-5))).toVar();
    const t0 = vec3(...ROOM.min).sub(cameraAt).mul(inv);
    const t1 = vec3(...ROOM.max).sub(cameraAt).mul(inv);
    const near3 = t0.min(t1);
    const far3 = t0.max(t1);
    const enter = max(max(near3.x, near3.y), max(near3.z, 0)).toVar();
    const leave = far3.x.min(far3.y).min(far3.z).min(far).toVar();
    const span = max(leave.sub(enter), 0).toVar();
    const shaftSteps = Math.max(6, Math.round(steps * 0.7));
    const shaftSum = float(0).toVar();
    for (let i = 0; i < shaftSteps; i++) {
      const p = cameraAt.add(ray.mul(enter.add(span.mul(pixel.add(i).div(shaftSteps))))).toVar();
      shaftSum.addAssign(air.windowAt(p).mul(air.haze(p)));
    }
    shaftSum.mulAssign(span.div(shaftSteps));

    const lamp = levels.lampColor.mul(lampSum).mul(LAMP_HAZE);
    const facing = dot(ray, vec3(...SUN_DIRECTION).negate());
    const phase = exp(facing.sub(1).mul(1.4)).mul(1.1).add(0.35);
    return lamp.add(air.shaftColor().mul(shaftSum).mul(SHAFT_HAZE).mul(phase));
  });
}
