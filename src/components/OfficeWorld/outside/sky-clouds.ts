import { LinearFilter, RenderTarget3D, RepeatWrapping, UnsignedByteType, Vector3 } from "three";
import type { Node, WebGPURenderer } from "three/webgpu";
import {
  Break,
  clamp,
  dot,
  exp,
  float,
  floor,
  Fn,
  fract,
  If,
  interleavedGradientNoise,
  Loop,
  max,
  min,
  mix,
  mod,
  sin,
  smoothstep,
  texture,
  texture3D,
  uniform,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { compileQuad, drawInto, fullQuad, quadUV, SkyDome } from "./sky-dome";
import { heapMap, HEAPS_SPAN } from "./sky-heaps.ts";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

const BLOCK = 64;
const SIZE = 1280;
const TILES = 16;
const STEPS = 64;
const EARTH = 900;
export const WIND = [0.011, -0.006] as const;

const corner = Fn(([cell, period]: [V3, F]) => {
  const c = mod(cell, period);
  const p = vec3(dot(c, vec3(127.1, 311.7, 74.7)), dot(c, vec3(269.5, 183.3, 246.1)), dot(c, vec3(113.5, 271.9, 124.6)));
  return fract(sin(p).mul(43758.5453));
});

const waves = Fn(([p, period]: [V3, F]) => {
  const i = floor(p).toVar();
  const f = fract(p).toVar();
  const u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)).toVar();
  const at = (x: number, y: number, z: number): F => {
    const o = vec3(x, y, z);
    return dot(corner(i.add(o), period).mul(2).sub(1), f.sub(o));
  };
  const near = mix(mix(at(0, 0, 0), at(1, 0, 0), u.x), mix(at(0, 1, 0), at(1, 1, 0), u.x), u.y);
  const far = mix(mix(at(0, 0, 1), at(1, 0, 1), u.x), mix(at(0, 1, 1), at(1, 1, 1), u.x), u.y);
  return mix(near, far, u.z).mul(0.75).add(0.5);
});

const heads = Fn(([p, period]: [V3, F]) => {
  const i = floor(p).toVar();
  const f = fract(p).toVar();
  const nearest = float(4).toVar();
  Loop(27, ({ i: n }) => {
    const k = float(n);
    const o = vec3(mod(k, 3), mod(floor(k.div(3)), 3), floor(k.div(9))).sub(1).toVar();
    const to = o.add(corner(i.add(o), period)).sub(f).toVar();
    nearest.assign(min(nearest, dot(to, to)));
  });
  return clamp(float(1).sub(nearest.sqrt()), 0, 1);
});

const blockOf = (p: V3): V4 => {
  const w = (n: number, add = 0): F => waves(p.mul(n).add(add), float(n));
  const h = (n: number, at = p): F => heads(at.mul(n), float(n));
  const bend = (n: number, add: number): V3 => vec3(w(n, add), w(n, add + 11), w(n, add + 22)).sub(0.5);
  const bent = p.add(bend(5, 1).mul(0.62)).add(bend(11, 2).mul(0.25)).toVar();
  const wide = w(4).mul(0.57).add(w(8).mul(0.28)).add(w(16).mul(0.15)).toVar();
  const round = h(4, bent).mul(0.62).add(h(8, bent).mul(0.26)).add(h(16, bent).mul(0.12)).toVar();
  const billows = clamp(round.add(wide.mul(round.oneMinus())).sub(0.52).div(0.42), 0, 1);
  const full = (n: F): F => clamp(n.sub(0.2).div(0.6), 0, 1);
  const small = h(8).mul(0.5).add(h(14).mul(0.3)).add(h(24).mul(0.2));
  return vec4(billows, full(small), full(w(3, 7).mul(0.6).add(w(6, 3).mul(0.4))), full(w(14).mul(0.6).add(w(28).mul(0.4))));
};

export type CloudKind = {
  cover: number;
  base: number;
  top: number;
  dense: number;
  span: number;
  ragged: number;
  heaped: number;
  patchy: number;
  clean: number;
  whole: number;
};

export const mixKinds = (a: CloudKind, b: CloudKind, t: number): CloudKind =>
  Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v + (b[k as keyof CloudKind] - v) * t])) as CloudKind;

const differs = (kind: CloudKind, now: Record<keyof CloudKind, { value: number }>): boolean =>
  Object.entries(kind).some(([k, v]) => Math.abs(v - now[k as keyof CloudKind].value) > 0.02);

export type Clouds = {
  look: (d: V3) => V4;
  prepare: (renderer: WebGPURenderer) => void;
  update: (renderer: WebGPURenderer, now: { kind: CloudKind; light: Vector3; clock: number; still: boolean }) => void;
  dispose: () => void;
};

export function buildClouds(clock: F): Clouds {
  const block = new RenderTarget3D(BLOCK, BLOCK, BLOCK, { type: UnsignedByteType, depthBuffer: false });
  const { texture: noise } = block;
  noise.name = "cloud noise";
  noise.generateMipmaps = false;
  noise.minFilter = noise.magFilter = LinearFilter;
  noise.wrapS = noise.wrapT = (noise as unknown as { wrapR: typeof RepeatWrapping }).wrapR = RepeatWrapping;
  const slice = uniform(0);
  const noiseQuad = fullQuad("Cloud noise", Fn(() => blockOf(vec3(quadUV(), slice)))());

  const now = {
    cover: uniform(0),
    base: uniform(1),
    top: uniform(2),
    dense: uniform(1),
    span: uniform(9),
    ragged: uniform(0.3),
    heaped: uniform(1),
    patchy: uniform(0.7),
    clean: uniform(0),
    whole: uniform(0),
  };
  let next = { kind: { cover: 0, base: 1, top: 2, dense: 1, span: 9, ragged: 0.3, heaped: 1, patchy: 0.7, clean: 0, whole: 0 }, light: new Vector3(0, 1, 0), clock: 0 };
  const light = uniform(new Vector3(0, 1, 0));
  const at = uniform(0);
  const turn = uniform(0);
  const wind = vec3(WIND[0], 0, WIND[1]);
  const block3 = texture3D(noise as never);
  const heaps = heapMap();
  const map = texture(heaps);
  const read = (p: V3): V4 => block3.sample(p).level(0 as never) as unknown as V4;

  const heapAt = (p: V3, h: F, fine: boolean): F => {
    const reach = (at2: V2): F => map.sample(at2.div(HEAPS_SPAN)).level(float(0)).r;
    if (!fine) {
      const top = reach(p.xz).toVar();
      return clamp(top.sub(h).mul(5), 0, 1).mul(smoothstep(0, 0.1, top)).mul(smoothstep(0, 0.05, h));
    }
    const q = p.div(now.span);
    const small = read(q.mul(3.1).add(vec3(at.mul(-0.0011), at.mul(0.0016), 0))).toVar();
    const tiny = read(q.mul(8.7).add(vec3(0.31, 0.11, 0.57))).toVar();
    const bent = vec2(small.b.add(tiny.a.mul(0.12)), small.a.add(tiny.b.mul(0.12))).sub(0.56).mul(0.7);
    const top = reach(p.xz.add(bent.mul(h.mul(1.5).add(0.35)))).toVar();
    const eaten = small.g.mul(0.6).add(tiny.g.mul(0.4)).oneMinus();
    const solid = top.sub(h).sub(eaten.mul(0.3).mul(h.mul(0.6).add(0.4)));
    return smoothstep(0, 1, solid.mul(7)).mul(smoothstep(0, 0.1, top)).mul(smoothstep(0, 0.1, h.sub(small.a.mul(0.05))));
  };

  const sheetAt = (p: V3, h: F, fine: boolean): F => {
    const q = p.div(now.span);
    const patches = read(vec3(q.x.mul(0.6), 0.37, q.z.mul(0.6)).add(vec3(0.13, 0, 0.71))).b;
    const heap = smoothstep(0, 0.07, h).mul(smoothstep(0.2, 1, h).mul(0.85).oneMinus());
    const sheet = smoothstep(0, 0.3, h).mul(smoothstep(1, 0.55, h));
    const parted = mix(patches, smoothstep(0.42, 0.58, patches), now.clean);
    const cover = clamp(now.cover.add(parted.sub(0.5).mul(now.patchy)), 0, 1).toVar();
    const room = cover.mul(mix(sheet, heap, now.heaped)).toVar();
    const body = read(q.add(vec3(0, at.mul(0.0006), 0))).r;
    const d = clamp(body.sub(room.oneMinus()).div(max(room, 0.05)), 0, 1).mul(max(cover, 0.001).pow(0.3)).toVar();
    if (!fine) return smoothstep(0, 0.45, d);
    const small = read(q.mul(4.3).add(vec3(at.mul(-0.0011), at.mul(0.0016), 0))).toVar();
    const tiny = read(q.mul(12.7).add(vec3(0.31, 0.11, 0.57))).g;
    const eaten = small.g.mul(0.52).add(small.a.mul(0.2)).add(tiny.mul(0.28)).oneMinus();
    return smoothstep(0, 0.35, d.sub(cover.oneMinus().mul(now.clean.add(1).mul(0.55))).sub(eaten.mul(now.ragged).mul(d.oneMinus())));
  };

  const vapour = (p: V3, h: F, fine: boolean): F => {
    const thick = float(0).toVar();
    If(now.whole.greaterThan(0.5), () => {
      thick.assign(heapAt(p, h, fine));
    }).Else(() => {
      thick.assign(sheetAt(p, h, fine));
    });
    return thick;
  };

  const dome = new SkyDome({
    name: "Clouds",
    size: SIZE,
    tiles: TILES,
    begin: () => {
      for (const [name, value] of Object.entries(next.kind)) now[name as keyof CloudKind].value = value;
      light.value.copy(next.light);
      turn.value = (turn.value + 0.618) % 1;
      return (at.value = next.clock);
    },
    draw: (d, place) => {
      const out = vec4(0).toVar();
      const seen = float(1).toVar();
      const up = max(d.y, 0.002).toVar();
      const reach = (height: F): F => height.mul(2).div(up.add(up.mul(up).add(height.mul(2 / EARTH)).sqrt()));
      const start = reach(now.base).toVar();
      const long = reach(now.top).sub(start).toVar();
      const step = long.div(STEPS).toVar();
      const grain = fract(interleavedGradientNoise(place.mul(SIZE)).add(turn)).toVar();
      const deep = now.top.sub(now.base).toVar();
      If(d.y.greaterThan(-0.02), () => {
        Loop(STEPS, ({ i }) => {
          const h = float(i).add(grain).div(STEPS).toVar();
          const p = d.mul(start.add(long.mul(h))).add(wind.mul(at)).toVar();
          const thick = vapour(p, h, true).toVar();
          If(thick.greaterThan(0.004), () => {
            const between = float(0).toVar();
            for (const [far, wide] of [[0.09, 0.14], [0.26, 0.2], [0.55, 0.38], [1.1, 0.7]] as const) {
              const q = p.add(light.mul(far));
              const at2 = h.add(light.y.mul(far).div(deep)).toVar();
              between.addAssign(vapour(q, at2, false).mul(wide).mul(smoothstep(1.02, 0.98, at2)));
            }
            const depth = between.mul(now.dense).toVar();
            const direct = exp(depth.negate()).mul(0.75).add(exp(depth.mul(-0.22)).mul(0.25)).mul(mix(1, smoothstep(-0.05, 0.3, h), now.whole));
            const low = vapour(p.sub(vec3(0, deep.mul(0.16), 0)), h.sub(0.16), false);
            const below = exp(h.mul(-2.1).sub(low.mul(1.15)));
            const high = vapour(p.add(vec3(0, deep.mul(0.2), 0)), h.add(0.2), false);
            const above = h.mul(0.6).add(0.4).mul(exp(high.mul(-1.1)));
            const passes = exp(thick.mul(now.dense).mul(step).mul(-3.2)).toVar();
            out.addAssign(vec4(direct, below, above, 1).mul(seen.mul(float(1).sub(passes))));
            seen.mulAssign(passes);
          });
          If(seen.lessThan(0.012), () => {
            Break();
          });
        });
      });
      return out;
    },
  });

  let ready = false;
  let asked: Promise<void> | null = null;
  let changed = 0;
  const prepare = (renderer: WebGPURenderer): void => {
    asked ??= compileQuad(renderer, block, noiseQuad)
      .then(() => {
        for (let i = 0; i < BLOCK; i++) {
          slice.value = (i + 0.5) / BLOCK;
          drawInto(renderer, block, noiseQuad, i);
        }
        ready = true;
        dome.prepare(renderer);
      })
      .catch((error: unknown) => console.warn("[office-next] the sky has no clouds.", error));
  };
  return {
    prepare,
    look: (d) =>
      dome.look(d, clock, (from, seconds) => {
        const middle = now.base.add(now.top).mul(0.5);
        const by = wind.mul(clamp(seconds, 0, 14)).mul(max(from.y, 0)).div(middle);
        return from.add(vec3(by.x, 0, by.z)).normalize();
      }),
    update: (renderer, { kind, light: to, clock: time, still }) => {
      if (!ready) return prepare(renderer);
      next = { kind, light: to, clock: time };
      const other = differs(kind, now) || light.value.distanceToSquared(to) > 0.001 || (still && at.value !== time);
      if (still && !other) return;
      if (other) changed = dome.pictures;
      dome.step(renderer, dome.pictures < changed + 3 ? 8 : 1, still);
    },
    dispose: () => {
      dome.dispose();
      block.dispose();
      heaps.dispose();
      noiseQuad.geometry.dispose();
      (noiseQuad.material as { dispose: () => void }).dispose();
    },
  };
}
