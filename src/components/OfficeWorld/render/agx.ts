import type { Node } from "three/webgpu";
import {
  clamp,
  dot,
  exp2,
  float,
  Fn,
  If,
  log2,
  mat3,
  max,
  min,
  mix,
  mod,
  pow,
  select,
  vec3,
} from "three/tsl";

/**
 * Blender's AgX view transform with the "Medium High Contrast" look, for both backends. The maths is the
 * TSL form of OfficeScene/tone-mapping.ts, which explains its source; /office keeps the GLSL form.
 * Input: linear Rec.709 with exposure applied. Output: display-linear Rec.709, 0..1.
 */
type V3 = Node<"vec3">;
type F = Node<"float">;

// Column vectors, as in the GLSL.
const SRGB_TO_REC2020 = mat3(
  vec3(0.6274038959346989, 0.06909728935823205, 0.016391438875150294),
  vec3(0.32928303837788375, 0.9195403950754587, 0.08801330787722594),
  vec3(0.04331306568741719, 0.011362315566309152, 0.8955952532476238),
);
const REC2020_TO_SRGB = mat3(
  vec3(1.660491002108435, -0.12455047452159074, -0.018150763354905317),
  vec3(-0.5876411387885498, 1.1328998971259603, -0.10057889800800762),
  vec3(-0.07284986331988486, -0.008349422604369452, 1.118729661362913),
);
const INSET = mat3(
  vec3(0.8566271562887791, 0.1373189722835517, 0.11189820804517955),
  vec3(0.09512124540253478, 0.761241987009081, 0.07679941456251739),
  vec3(0.048251598308686, 0.10143904070736745, 0.8113023773923032),
);
const INSET_INV = mat3(
  vec3(1.1974410719513282, -0.19647462566858764, -0.1465574085281157),
  vec3(-0.14426152214751012, 1.3540951390274547, -0.10828405113695676),
  vec3(-0.053179549803817824, -0.15762051335886718, 1.2548414596650723),
);
const OUTSET = mat3(
  vec3(1.1271005696301195, -0.14132975442135334, -0.14132975442135348),
  vec3(-0.11060663857826031, 1.1578236854732125, -0.11060663857826054),
  vec3(-0.016493931051858916, -0.016493931051858812, 1.251936392999614),
);
const LUMA2020 = vec3(0.2589235355689848, 0.6104985346066525, 0.13057792982436284);
const LUMA709 = vec3(0.20677378901881985, 0.6581297877444917, 0.13509642323668852);

const peak = (v: V3): F => max(v.r, max(v.g, v.b));
const floorOf = (v: V3): F => min(v.r, min(v.g, v.b));

const guard2020 = Fn(([rgb]: [V3]) => {
  const inv = peak(rgb).sub(rgb).toVar();
  const yComp = peak(inv).sub(dot(inv, LUMA2020)).add(dot(rgb, LUMA2020)).toVar();
  const ro = rgb.add(max(floorOf(rgb).negate(), 0)).toVar();
  const invRo = peak(ro).sub(ro).toVar();
  const yNew = peak(invRo).sub(dot(invRo, LUMA2020)).add(dot(ro, LUMA2020)).toVar();
  return ro.mul(select(yNew.greaterThan(yComp), yComp.div(max(yNew, 1e-20)), float(1)));
});

const guard709 = Fn(([rgb]: [V3]) => {
  const inv = peak(rgb).sub(rgb).toVar();
  const luma = dot(rgb, LUMA709).toVar();
  const yComp = peak(inv).sub(dot(inv, LUMA709)).add(luma);
  const y = mix(yComp, luma, clamp(pow(max(luma, 1e-10), 0.08), 0, 1)).toVar();
  const ro = rgb.add(max(floorOf(rgb).negate(), 0)).toVar();
  const invRo = peak(ro).sub(ro).toVar();
  const rawNew = dot(ro, LUMA709).toVar();
  const yCompNew = peak(invRo).sub(dot(invRo, LUMA709)).add(rawNew);
  const yNew = mix(yCompNew, rawNew, clamp(pow(max(rawNew, 1e-10), 0.08), 0, 1)).toVar();
  return ro.mul(select(yNew.greaterThan(y), y.div(max(yNew, 1e-20)), float(1)));
});

const rgbToHsv = Fn(([c]: [V3]) => {
  const mx = peak(c).toVar();
  const d = mx.sub(floorOf(c)).toVar();
  const h = float(0).toVar();
  If(d.greaterThan(0), () => {
    If(mx.equal(c.r), () => {
      h.assign(mod(c.g.sub(c.b).div(d), 6));
    })
      .ElseIf(mx.equal(c.g), () => {
        h.assign(c.b.sub(c.r).div(d).add(2));
      })
      .Else(() => {
        h.assign(c.r.sub(c.g).div(d).add(4));
      });
  });
  return vec3(h.div(6), select(mx.greaterThan(0), d.div(max(mx, 1e-20)), float(0)), mx);
});

/** Branch-free form of the six hue sectors. */
const hsvToRgb = Fn(([hsv]: [V3]) => {
  const k = mod(vec3(5, 3, 1).add(hsv.x.mul(6)), 6).toVar();
  const w = clamp(min(k, vec3(4).sub(k)), 0, 1);
  return vec3(hsv.z).sub(w.mul(hsv.z.mul(hsv.y)));
});

const PIVOT = 0.6060606060606061;

/** Both halves of the AgX curve: at any x one of them is 0. */
const sigmoid = Fn(([x]: [V3]) => {
  const toe = max(vec3(PIVOT).sub(x).mul(4.242714325608865), vec3(1e-6)).toVar();
  const shoulder = max(x.sub(PIVOT).mul(3.355712738751736), vec3(1e-6)).toVar();
  const low = toe.div(pow(pow(toe, vec3(1.5)).add(1), vec3(1 / 1.5))).mul(-0.5656756066543746);
  const high = shoulder.div(pow(pow(shoulder, vec3(1.5)).add(1), vec3(1 / 1.5))).mul(0.7151982862790444);
  return low.add(high).add(0.4894370895738783);
});

export const agx = Fn(([color]: [V3]) => {
  const c = guard2020(SRGB_TO_REC2020.mul(color)).toVar();
  c.assign(INSET.mul(c));
  // The look: contrast 1.2 around middle grey in 25-stop AgX Log space.
  const u = clamp(log2(max(c, vec3(1e-10))).add(12.47393).div(25), 0, 1);
  c.assign(exp2(u.sub(0.4).mul(1.2).add(0.4).mul(25).sub(12.47393)));
  c.assign(REC2020_TO_SRGB.mul(INSET_INV.mul(c)));

  // AgX Base image formation in Rec.2020, then back to Rec.709.
  c.assign(INSET.mul(guard2020(SRGB_TO_REC2020.mul(c))));
  const pre = rgbToHsv(c).toVar();
  const logc = clamp(log2(max(c, vec3(1e-10)).div(0.18)).add(10).div(16.5), 0, 1);
  const s = pow(max(sigmoid(logc), vec3(1e-10)), vec3(2.4)).toVar();
  const post = rgbToHsv(s).toVar();
  const turn = post.x.sub(pre.x).toVar();
  turn.subAssign(select(turn.greaterThan(0.5), float(1), float(0)));
  turn.addAssign(select(turn.lessThan(-0.5), float(1), float(0)));
  c.assign(hsvToRgb(vec3(mod(pre.x.add(turn.mul(0.4)), 1), post.y, post.z)));
  c.assign(guard709(REC2020_TO_SRGB.mul(OUTSET.mul(c))));
  return clamp(c, 0, 1);
});
