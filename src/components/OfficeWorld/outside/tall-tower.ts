import type { Texture } from "three";
import { Mesh, MeshBasicNodeMaterial, type Node } from "three/webgpu";
import { attribute, cameraPosition, cos, dot, float, floor, Fn, max, mix, positionWorld, sin, smoothstep, step, vec2, vec3, vec4 } from "three/tsl";
import type { Levels } from "../render/levels";
import { covered, hash2 } from "./rooms";
import { skyLight } from "./sky";
import { seenFar } from "./strip-material";
import { LEVELS, TALL, tallPlan } from "./tall-plan.ts";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V3 = Node<"vec3">;

const TAU = Math.PI * 2;
/** Seconds that the colours on the shaft need for one round, and real metres from one colour to the same one higher up. */
const ROUND = 64;
const STRETCH = 620;
/** The ride along the mast goes up and down in so many seconds. */
const RIDE = 26;

/** The tall tower: the shader lights its shaft, draws its net and its floors, and moves its lamps. */
export function buildTallTower(levels: Levels, clouds: Texture): Mesh {
  const { clock } = weatherOf(levels);
  const m = new MeshBasicNodeMaterial();
  m.name = "Tall tower";
  /** Lavender, ice, sea green and rose, one after the other. */
  const tint = (x: F): V3 => {
    const near = (quarter: number): F => cos(x.sub(quarter * (TAU / 4))).max(0).pow2();
    return vec3(0.33, 0.2, 1).mul(near(0)).add(vec3(0.12, 0.45, 1).mul(near(1))).add(vec3(0.05, 0.72, 0.6).mul(near(2))).add(vec3(1, 0.17, 0.42).mul(near(3)));
  };
  m.fragmentNode = Fn(() => {
    const glowing = attribute<"vec4">("glow", "vec4").toVar();
    const kind = glowing.w;
    const is = (what: number): F => step(what - 0.5, kind).mul(step(kind, what + 0.5));
    const tone = attribute<"vec4">("tone", "vec4");
    const paint = tone.rgb.mul(tone.rgb).toVar();
    const n = attribute<"vec4">("normal", "vec4").xyz.normalize().toVar();
    const cell = attribute<"vec4">("cell", "vec4").toVar();
    const p = cell.xy;
    const w = p.fwidth().clamp(1e-4, 1).toVar();
    const high = cell.z.toVar();
    const ray = positionWorld.sub(cameraPosition).normalize().toVar();
    const part = (at: F, from: number, to: number, width: F): F => covered(at, float(from), float(to), width).clamp(0, 1);

    // Lamps at the feet and under the pod wash the concrete. Their colour climbs.
    const x = high.div(STRETCH).sub(clock.div(ROUND)).mul(TAU);
    const facing = dot(n, ray).negate().max(0).toVar();
    const wash = high.div(74).negate().exp().mul(0.62).add(high.sub(LEVELS.pod).abs().div(17).negate().exp().mul(0.4)).add(0.2);
    // Three shallow grooves run up every side of a leg.
    const groove = mix(0.8, 1, part(p.x.mul(4), 0.1, 0.9, w.x.mul(4)).max(step(0.99, cell.w)));
    const shaft = mix(tint(x.add(n.x.mul(0.12))), vec3(0.72, 0.74, 1), 0.22).mul(wash).mul(facing.mul(0.85).add(0.2)).mul(groove).mul(0.95);

    // The net: coloured tubes that cross before dark glass.
    const both = w.x.add(w.y).toVar();
    const line = (at: F): F => part(at.add(0.07), 0, 0.14, both);
    const [one, two] = [line(p.x.add(p.y)), line(p.x.sub(p.y))];
    const slow = clock.div(41).mul(TAU);
    const tubes = tint(slow.add(p.x.mul(TAU / 13))).mul(one).add(tint(slow.negate().add(2.2).add(p.x.mul(TAU / 26))).mul(two)).mul(1.05).add(vec3(0.012, 0.014, 0.026));

    // Three floors: warm rooms behind dark glass, a bright line at each floor.
    const pane = part(p.x, 0.08, 0.92, w.x).mul(part(p.y, 0.2, 0.86, w.y)).toVar();
    const room = hash2(floor(p.add(0.001)));
    const rooms = mix(vec3(1, 0.5, 0.2), vec3(0.5, 0.42, 1), step(0.8, room)).mul(mix(0.32, step(0.42, room).mul(0.75).add(0.05), smoothstep(0.7, 0.35, w.x))).mul(pane).mul(0.34);
    const mirror = skyLight(levels, ray.reflect(n)).mul(pane.mul(0.32).add(0.06)).toVar();

    // Lamps around the rims, with a slow wave of light that goes around with them.
    const bulbs = part(p.x, 0.22, 0.78, w.x).mul(1.2).add(0.22).mul(sin(p.x.mul(TAU / 18).sub(clock.mul(0.7))).mul(0.22).add(0.9));

    // The mast: red bars, the ride that climbs it, and lamps that breathe for the pilots.
    const bars = part(p.y.add(p.x.fract().sub(0.5).abs()), 0.16, 0.9, w.y).mul(0.55).add(0.5);
    const rise = sin(clock.mul(TAU / RIDE)).mul(0.5).add(0.5);
    const rider = high.sub(rise.mul(LEVELS.step - LEVELS.mast - 12).add(LEVELS.mast + 5)).div(2.2).pow2().negate().exp();
    const breath = smoothstep(-0.3, 0.9, sin(clock.mul(TAU / 3.1).add(high.mul(0.1)))).mul(0.85).add(0.15);
    const lamp = step(8.5, cell.w);
    const mast = mix(vec3(1, 0.035, 0.022).mul(bars).mul(0.85).add(vec3(1, 0.62, 0.3).mul(rider).mul(1.7)), vec3(1, 0.03, 0.02).mul(breath).mul(4), lamp);

    const glow = shaft
      .mul(is(TALL.concrete))
      .add(tubes.mul(is(TALL.net)))
      .add(rooms.add(mirror).mul(is(TALL.glass)))
      .add(glowing.rgb.mul(bulbs.mul(is(TALL.lamps)).mul(1.35).add(is(TALL.solid))))
      .add(mast.mul(is(TALL.mast)));
    // By day the net is thin white bars, and the glass shows the sky.
    const albedo = paint.add(vec3(0.42).mul(max(one, two)).mul(is(TALL.net))).mul(mix(1, groove, is(TALL.concrete)));
    return vec4(seenFar(levels, clouds, { n, albedo, wash: float(0), glow, dayLight: mirror.mul(is(TALL.glass)).mul(facing.oneMinus().mul(0.7).add(0.3)) }), 1);
  })();
  const mesh = new Mesh(tallPlan().geometry, m);
  mesh.name = "Tall tower";
  return mesh;
}
