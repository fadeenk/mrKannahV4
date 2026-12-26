import { atan, clamp, dot, float, Fn, max, min, mix, mx_noise_float, select, smoothstep, step, vec2, vec3, vec4 } from "three/tsl";
import { bell, bent, chance, DUCT, mirrored, studio, type F, type MakeSkin, type V2, type V3 } from "./body";

/** Millimetres from the middle of a duct to the wire that parts the coil around it from the back. */
const WIRE = 31.6;
const WIRE_HALF = 0.62;
/** Middle of the coil's round section, from the middle of the duct. */
const COIL = 30.6;
/** Scales along a coil: even, or the last row does not meet the first. */
const ALONG = 42;
/** The coil's own height, and the share of a slope that counts for the size of the scales on it. */
const CREST = 3.9;
const ON_SLOPE = 0.72;
/** One scale: its width, and how far its row is from the next one. */
const WIDTH = 6;
const ROW = 4.6;
/** How far the band of light is from the next one, and how many bands pass in a second. */
const WAVE = 150;
const PACE = 0.085;

type Tile = { slope: V2; edge: F; deep: F; own: F };

/** Scales like tiles on a roof: `u` goes across them and `v` along them, to their free ends. */
function tiles(u: F, v: F): Tile {
  const half = WIDTH / 2;
  const row = v.div(ROW).floor().toVar();
  const s = v.div(ROW).sub(row).toVar();
  const across = (r: F): { x: F; column: F } => {
    const shifted = u.div(WIDTH).sub(r.mul(0.5).fract());
    const column = shifted.add(0.5).floor();
    return { x: shifted.sub(column).mul(WIDTH), column };
  };
  // The scale of the row before lies on top, as far as its free end reaches.
  const upper = across(row.sub(1));
  const lower = across(row);
  const x = upper.x.toVar();
  const wide = float(1).sub(s.pow(1.75)).mul(half);
  const lean = s.pow(0.75).mul((half * 1.75) / ROW);
  const edge = wide.sub(x.abs()).div(lean.mul(lean).add(1).sqrt()).toVar();
  const on = step(0, edge);
  const nearX = mix(lower.x, x, on).toVar();
  const t = mix(s, s.add(1), on).mul(0.5);
  const out = vec2(x.sign(), lean).normalize();
  const rolled = smoothstep(0.85, 0, edge).mul(on);
  // A dome with a keel along its middle, which rises to the free end.
  const dome = nearX.mul(-0.17).sub(nearX.sign().mul(bell(nearX.abs().sub(0.42), 0.4)).mul(0.34));
  const slope = vec2(dome, float(0.2)).sub(out.mul(rolled).mul(0.95));
  const deep = mix(smoothstep(0, 1.9, edge.negate()).mul(0.85).add(0.06), mix(float(0.55), float(1), t), on);
  const own = chance(vec2(mix(lower.column, upper.column, on).add(40), row.sub(on).mod(ALONG).add(40)));
  return { slope, edge: mix(float(9), edge, on), deep, own };
}

/** Golden dragon scales: they lie along the back, and coil around the four ducts. */
const scales: MakeSkin = ({ surfaces, levels, body, clock }) => {
  const { at, normal, open, pixel } = body;
  const side = vec2(select(at.x.lessThan(0), -1, 1), select(at.z.lessThan(0), -1, 1));
  const from = at.xz.sub(side.mul(vec2(DUCT.x, DUCT.z)));
  const far = from.length();
  const inward = dot(from, side).div(far).mul(-Math.SQRT1_2);
  /** Above 0 on the back, below 0 on a coil. */
  const zone = min(far.sub(WIRE), inward.sub(0.16).mul(far));

  const onBack = step(0, zone);
  const radial = vec3(from.x.div(far), 0, from.y.div(far));
  // Along the outer side of every coil the scales point to the tail.
  const turn = atan(from.y, from.x.mul(side.x)).mul((ALONG * ROW) / (2 * Math.PI));
  // The way over a coil: up the wall of the duct, over the crest and down its outer side.
  const falls = step(COIL, far).mul(step(inward, 0.16));
  const over = far.sub(DUCT.hole).add(mix(at.y, float(CREST * 2).sub(at.y), falls)).mul(ON_SLOPE + 0.1);
  // The crest of the back, along its middle. A scale on its flank is as big as one on top.
  const crest = at.z.add(4).div(64).pow2().oneMinus().max(0.02).sqrt().mul(15).add(3);
  const flank = clamp(at.x.div(4), -1, 1).mul(crest.sub(at.y).max(0)).mul(ON_SLOPE);
  const ends = clamp(at.z.div(6), -1, 1).mul(float(18).sub(crest)).mul(ON_SLOPE);
  const tileAt = vec2(mix(over, at.x.add(flank), onBack), mix(turn, at.z.add(ends), onBack));

  /** The slope of the shell, and how deep a pixel lies between the scales. */
  const relief = Fn(() => {
    const tile = tiles(tileAt.x, tileAt.y);

    const alongCoil = vec3(radial.z.negate(), 0, radial.x).mul(side.x);
    const aroundCoil = radial.mul(normal.y).sub(vec3(0, dot(normal, radial), 0));
    const alongBack = vec3(0, 0, 1).sub(normal.mul(normal.z)).normalize();
    const overBack = vec3(1, 0, 0).sub(normal.mul(normal.x)).normalize();
    const u = mix(aroundCoil, overBack, onBack);
    const v = mix(alongCoil, alongBack, onBack);
    const slope = u.mul(tile.slope.x).add(v.mul(tile.slope.y));

    const wire = smoothstep(WIRE_HALF + 0.12, WIRE_HALF - 0.12, zone.abs()).toVar();
    const round = radial.mul(clamp(zone.div(WIRE_HALF), -1, 1).mul(-0.85));
    // Where a scale is only a few pixels wide, the light of its mean stays.
    const seen = smoothstep(1.25, 0.4, pixel);
    return vec4(mix(slope, round, wire).mul(seen), mix(float(1), mix(tile.deep, float(1), wire), seen));
  })();

  /** The bright rim of each scale, its own tone, the wire, and the groove along the wire. */
  const drawn = Fn(() => {
    const tile = tiles(tileAt.x, tileAt.y);
    const soft = max(pixel.mul(0.8), 0.12);
    const rim = smoothstep(soft.add(0.3), 0.1, tile.edge.sub(0.12).abs());
    const wire = smoothstep(WIRE_HALF + 0.12, WIRE_HALF - 0.12, zone.abs());
    const groove = smoothstep(WIRE_HALF, WIRE_HALF + 1.1, zone.abs()).mul(0.75).add(0.25);
    return vec4(rim.mul(wire.oneMinus()), tile.own, wire, mix(groove, float(1), wire));
  })();

  const depth = relief.w.mul(drawn.w).mul(open.mul(0.6).add(0.4));
  const gold = mix(vec3(1, 0.36, 0.028), vec3(1, 0.58, 0.1), drawn.y);
  const metal: V3 = mix(mix(vec3(0.3, 0.04, 0.002), gold, smoothstep(0.1, 0.8, depth)), vec3(1, 0.6, 0.17), drawn.z);

  // The light runs from the nose to the tail, and its front is not straight.
  const lag = mx_noise_float(at.mul(0.028)).mul(0.13);
  const phase = at.z.div(WAVE).add(lag).add(0.42).sub(clock.mul(PACE)).fract();
  const wave = bell(phase.sub(0.5), 0.1);
  const fire = vec3(1, 0.58, 0.07);
  const edgeLight = fire.mul(drawn.x).mul(wave.mul(1.3).add(0.05));
  const below = vec3(1, 0.13, 0.004).mul(smoothstep(0.55, 0.05, relief.w)).mul(wave.mul(1.1).add(0.03));

  const m = surfaces.live();
  m.metalness = 1;
  m.colorNode = metal.mul(depth.mul(0.85).add(0.15)).mul(1.25);
  m.roughnessNode = mix(float(0.26), float(0.16), drawn.z);
  m.normalNode = bent(normal, relief.xyz);
  const shine = studio(mirrored()).mul(metal).mul(depth).mul(levels.night.mul(1.1).add(0.12));
  m.emissiveNode = shine.add(edgeLight).add(below);
  return m;
};

export default scales;
