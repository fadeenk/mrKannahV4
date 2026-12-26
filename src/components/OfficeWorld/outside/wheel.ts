import type { Texture } from "three";
import { Mesh, MeshBasicNodeMaterial, type Node } from "three/webgpu";
import { attribute, cameraPosition, cos, dot, float, Fn, max, mix, positionGeometry, positionWorld, sin, smoothstep, step, vec2, vec3, vec4 } from "three/tsl";
import type { Levels } from "../render/levels";
import { covered } from "./rooms";
import { hazeColor } from "./sky";
import { seenFar } from "./strip-material";
import { weatherOf } from "./weather";
import { axle, CABINS, TURN, WHEEL, wheelPlan } from "./wheel-plan.ts";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

const TAU = Math.PI * 2;
/** Seconds that the colours take for one lap around the rim. */
const LAP = 52;

/** How far the wheel has turned, radians. It stands still while the weather's clock does. */
export const turned = (levels: Levels): F => weatherOf(levels).clock.div(TURN).fract().mul(TAU);
export const rolled = (at: V2, angle: F): V2 => {
  const [c, s] = [cos(angle), sin(angle)];
  return vec2(at.x.mul(c).sub(at.y.mul(s)), at.x.mul(s).add(at.y.mul(c)));
};

/** Violet, rose, amber and blue, one after the other around the rim. `at` is an angle in the world. */
export function rimColor(levels: Levels, at: F): V3 {
  const x = at.sub(weatherOf(levels).clock.mul(TAU / LAP));
  const near = (quarter: number): F => cos(x.sub(quarter * (TAU / 4))).max(0).pow2();
  return vec3(0.27, 0.035, 1)
    .mul(near(0))
    .add(vec3(1, 0.035, 0.3).mul(near(1)))
    .add(vec3(1, 0.23, 0.02).mul(near(2)))
    .add(vec3(0.012, 0.34, 1).mul(near(3)));
}

/** The wheel: the shader turns the rim and keeps the cabins upright. The cables belong to the lattice's draw. */
export function buildWheel(levels: Levels, clouds: Texture): Mesh {
  const { clock } = weatherOf(levels);
  const m = new MeshBasicNodeMaterial();
  m.name = "Wheel";
  const arm = attribute<"vec3">("arm", "vec3");
  const angle = turned(levels);
  m.positionNode = Fn(() => {
    const p = positionGeometry.toVar();
    return vec3(mix(p.xy, rolled(p.xy, angle), arm.z).add(rolled(arm.xy, angle)), p.z);
  })();
  const normal = attribute<"vec4">("normal", "vec4").xyz;
  const turnedNormal = vec3(mix(normal.xy, rolled(normal.xy, angle), arm.z), normal.z).toVarying();

  m.fragmentNode = Fn(() => {
    const n = turnedNormal.normalize().toVar();
    const tone = attribute<"vec4">("tone", "vec4");
    const cell = attribute<"vec4">("cell", "vec4").toVar();
    const kind = attribute<"vec4">("glow", "vec4").w.toVar();
    const is = (what: number): F => step(what - 0.5, kind).mul(step(kind, what + 0.5));
    const hub = vec3(...axle());
    const from = positionWorld.sub(hub).toVar();
    const out = from.xy.normalize().toVar();
    const color = rimColor(levels, from.y.atan(from.x)).toVar();

    // Rim: rows of lamps on its faces, with three soft waves of light that run along them.
    const row = cell.x.mul((CABINS * 12) / TAU).toVar();
    const lamps = covered(row, float(0.2), float(0.8), row.fwidth().clamp(1e-3, 1)).clamp(0, 1).mul(0.5).add(0.7);
    const waves = sin(from.y.atan(from.x).mul(3).sub(clock.mul(0.42))).mul(0.24).add(0.9);
    const inward = max(dot(n.xy, out).negate(), 0);
    const rim = color.mul(lamps).mul(waves).mul(inward.mul(-0.7).add(1)).mul(1.4);

    // Cabins: a white shell, dark glass between eight ribs, and a warm room behind it.
    const w = vec2(cell.x.fwidth(), cell.y.fwidth()).toVar();
    const belt = smoothstep(float(0.33).sub(w.y), float(0.33).add(w.y), cell.y).mul(smoothstep(float(0.88).add(w.y), float(0.88).sub(w.y), cell.y));
    const glass = belt.mul(covered(cell.x.mul(8), float(0.1), float(0.9), w.x.mul(8).clamp(1e-3, 1)).clamp(0, 1)).toVar();
    const room = mix(vec3(1, 0.5, 0.19), vec3(0.5, 0.7, 1), step(0.6, cell.z.mul(7).fract())).mul(smoothstep(0.3, 0.86, cell.y).mul(0.75).add(0.25));
    const fromRim = color.mul(max(dot(n.xy, out).negate(), 0).mul(0.75).add(0.05));
    const cabin = mix(fromRim.add(vec3(0.11, 0.115, 0.13)), room.mul(0.7), glass);

    // Legs: lamps at their feet throw a cool light up, strongest on the side that they stand on.
    const ray = positionWorld.sub(cameraPosition).normalize().toVar();
    const legs = vec3(0.26, 0.38, 1).mul(cell.y.mul(-2.6).exp().mul(0.6).add(0.07)).mul(max(dot(n, ray).negate(), 0).pow(1.5).mul(0.9).add(0.22));
    const axleLight = mix(color, vec3(0.8, 0.86, 1), 0.45).mul(0.62);
    const steel = color.mul(0.34).add(0.05);
    const glow = rim.mul(is(WHEEL.rim)).add(cabin.mul(is(WHEEL.cabin))).add(legs.mul(is(WHEEL.leg))).add(axleLight.mul(is(WHEEL.hub))).add(steel.mul(is(WHEEL.steel)));

    const isGlass = glass.mul(is(WHEEL.cabin)).toVar();
    const mirror = hazeColor(levels, ray.reflect(n)).mul(isGlass).mul(0.5);
    return vec4(
      seenFar(levels, clouds, {
        n,
        albedo: mix(tone.rgb.mul(tone.rgb), vec3(0.035, 0.045, 0.055), isGlass),
        wash: float(0),
        glow,
        dayLight: mirror,
      }),
      1,
    );
  })();
  const { geometry } = wheelPlan();
  const mesh = new Mesh(geometry, m);
  mesh.name = "Wheel";
  mesh.position.set(...axle());
  // The box around its corners knows nothing of the cabins, which the shader puts in their places.
  geometry.computeBoundingSphere();
  if (geometry.boundingSphere) geometry.boundingSphere.radius += 6;
  return mesh;
}
