import { atan, exp, float, Fn, fwidth, mix, positionWorld, smoothstep, vec2, vec3 } from "three/tsl";
import { bent, chance, hills, mirrored, still, type F, type MakeSkin, type V3 } from "./body";

/** How high the waves in the metal are, millimetres, and how long. */
const WAVES = [
  { high: 5.6, long: 34, pace: 0.16 },
  { high: 1.25, long: 13, pace: 0.24 },
] as const;
/** The balcony begins here, and the bright towers stand on its far side. */
const OUTSIDE = 0.1;
/** A back that lies flat mirrors only the sky, so the towers reach higher in this mirror than they do. */
const TALL = 0.7;

/** The towers as a mirror sees them: soft columns of coloured light above a dark line. */
const towers = Fn(([to]: [V3]): V3 => {
  const turn = atan(to.x, to.z).mul(3.2).toVar();
  const soft = fwidth(turn).toVar();
  const seen = vec3(0).toVar();
  for (const [grid, high, shift] of [
    [1, 0.72, 0],
    [2.3, 0.4, 9],
  ] as const) {
    const at = turn.mul(grid).add(shift);
    const cell = at.floor().toVar();
    const a = chance(vec2(cell.add(90), shift)).toVar();
    const b = chance(vec2(cell.add(41), shift + 5)).toVar();
    const side = at.fract().sub(0.5).abs();
    const edge = soft.mul(grid).add(0.05);
    const body = smoothstep(edge.add(0.4), float(0.4).sub(edge), side);
    const top = a.mul(high).add(0.07);
    const column = smoothstep(top.add(0.05), top.sub(0.03), to.y).mul(smoothstep(-0.1, 0.03, to.y)).mul(body);
    const warm = mix(vec3(1, 0.46, 0.12), vec3(1, 0.06, 0.4), smoothstep(0.42, 0.55, b));
    const color = mix(warm, vec3(0.06, 0.5, 1), smoothstep(0.68, 0.8, b));
    // Most of them stay dark: a mirror needs black beside its lights.
    seen.addAssign(color.mul(column).mul(smoothstep(0.42, 0.62, a)).mul(0.95));
  }
  // The streets below throw a warm glow, and the haze over them is violet.
  const glow = exp(to.y.sub(0.02).div(0.045).pow2().negate());
  seen.addAssign(vec3(1, 0.42, 0.1).mul(glow).mul(1.1));
  seen.addAssign(vec3(0.16, 0.03, 0.36).mul(exp(to.y.max(0).mul(-3.4))).mul(0.2));
  return vec3(seen.mul(smoothstep(-0.35, 0.25, to.z)));
});

/** A mirror that flows: slow waves run through polished metal. */
const chrome: MakeSkin = ({ surfaces, levels, body, clock }) => {
  const { at, normal, hollow, facing, open, pixel } = body;

  const slope = Fn(() => {
    const sum = vec3(0).toVar();
    for (const { high, long, pace } of WAVES) {
      const flow = vec3(0, clock.mul(pace), clock.mul(-pace * 0.75));
      const wave = hills(at.div(long).add(flow)).xyz;
      sum.addAssign(wave.mul(high / long).mul(smoothstep(long * 0.4, long * 0.12, pixel)));
    }
    return vec3(sum.sub(normal.mul(sum.dot(normal))).mul(hollow.mul(-0.75).add(1)));
  })();

  /** A room of soft lamps, for the places where the real one is dark. */
  const lamps = Fn(() => {
    const to = mirrored().toVar();
    const band = (from: number, wide: number): F => exp(to.y.sub(from).div(wide).pow2().negate());
    const cold = vec3(0.62, 0.78, 1).mul(band(0.62, 0.13)).mul(0.62);
    const warm = vec3(1, 0.72, 0.42).mul(band(0.14, 0.05)).mul(0.75);
    const high = vec3(0.8, 0.88, 1).mul(smoothstep(0.86, 0.99, to.y)).mul(0.7);
    const dark = vec3(0.012, 0.014, 0.02).add(vec3(0.05, 0.055, 0.075).mul(smoothstep(-1, 0.7, to.y)));
    const lines = still(to);
    const inRoom = cold.add(warm).add(high).mul(lines).add(dark);
    const outside = towers(to.mul(vec3(1, TALL, 1))).mul(lines.mul(0.8).add(0.2)).mul(0.92).add(inRoom.mul(vec3(0.3, 0.33, 0.45)));
    return mix(inRoom, outside, smoothstep(OUTSIDE - 0.2, OUTSIDE + 0.1, positionWorld.z));
  })();

  const m = surfaces.live();
  m.metalness = 1;
  m.roughnessNode = mix(float(0.035), float(0.36), hollow);
  const out = smoothstep(OUTSIDE - 0.2, OUTSIDE + 0.1, positionWorld.z).mul(levels.night);
  // By day a white sky and white walls would make a white cup of it: a dark ground and a deep sky keep it a mirror.
  const shaded = Fn(() => {
    const up = mirrored().y.toVar();
    const ground = mix(vec3(0.13, 0.125, 0.13), vec3(1), smoothstep(0.04, 0.26, up));
    return vec3(ground.mul(mix(vec3(1), vec3(0.2, 0.31, 0.5), smoothstep(0.42, 0.86, up))));
  })();
  m.colorNode = vec3(0.9, 0.92, 0.96)
    .mul(out.mul(-0.4).add(1))
    .mul(mix(shaded, vec3(1), levels.night));
  m.normalNode = bent(normal, slope);
  const edge = facing.oneMinus().pow(4).mul(0.12);
  m.emissiveNode = lamps.add(edge).mul(open.mul(0.5).add(0.5)).mul(levels.night.mul(0.6).add(0.1));
  return m;
};

export default chrome;
