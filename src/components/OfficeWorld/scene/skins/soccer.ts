import { atan, clamp, cos, dot, float, Fn, Loop, max, min, mix, select, sin, smoothstep, step, vec2, vec3, vec4 } from "three/tsl";
import { LIFT } from "../drone-coat";
import { bent, DUCT, gloss, type F, type MakeSkin, type V2, type V3 } from "./body";

const TURNS = 3;
const CREST = { far: 30.6, high: 3.9, over: 6.8 } as const;
const BACK = 31.6;
const BACK_BALL = 21;
const ON_SLOPE = 0.72;
const LAST = 1.05;

const PENTAGON = Math.atan(0.5);
const HEXAGONS = [0.9184, 0.1887] as const;
const FIFTH = (Math.PI * 2) / 5;
const FARTHER = 0.97415;
const RING_BALL = CREST.far / (TURNS * Math.cos(PENTAGON));

const PUFFED = 0.34;
const ROUNDED = 2.2;
const SEAM = 0.17;

const onBall = (high: number, turn: number): V3 =>
  vec3(Math.cos(high) * Math.cos(turn), Math.sin(high), Math.cos(high) * Math.sin(turn));

const panels = Fn(([high, turn]: [F, F]): V2 => {
  const beside = turn.div(FIFTH).fract().sub(0.5).abs().mul(FIFTH);
  const t = select(high.lessThan(0), beside, float(FIFTH / 2).sub(beside)).toVar();
  const h = high.abs().toVar();
  const p = vec3(cos(h).mul(cos(t)), sin(h), cos(h).mul(sin(t))).toVar();
  const upper = dot(p, onBall(HEXAGONS[0], FIFTH / 2)).toVar();
  const middle = dot(p, onBall(HEXAGONS[1], FIFTH / 2)).toVar();
  const lower = dot(p, onBall(-HEXAGONS[1], 0));
  const both = max(upper, middle).toVar();
  const first = max(both, lower).toVar();
  const second = max(max(min(upper, middle), min(both, lower)), dot(p, onBall(HEXAGONS[0], -FIFTH / 2)));
  const five = max(max(p.y, dot(p, onBall(PENTAGON, 0))), dot(p, onBall(-PENTAGON, FIFTH / 2)));
  const inside = five.mul(FARTHER).sub(first).div(0.6332).toVar();
  return vec2(inside, max(min(first.sub(second).div(0.7136), inside.negate()), inside));
});

const soccer: MakeSkin = ({ surfaces, levels, body }) => {
  const { at, normal, facing, open, pixel } = body;
  const side = vec2(select(at.x.lessThan(0), -1, 1), select(at.z.lessThan(0), -1, 1));
  const from = at.xz.sub(side.mul(vec2(DUCT.x, DUCT.z)));
  const far = from.length().max(1);
  const inward = dot(from, side).div(far).mul(-Math.SQRT1_2);
  const zone = min(far.sub(BACK), inward.sub(0.16).mul(far));
  const onBack = step(0, zone);
  const ball = mix(float(RING_BALL), float(BACK_BALL), onBack);

  const falls = step(CREST.far, far).mul(step(inward, 0.16));
  const over = far.sub(DUCT.hole).add(mix(at.y, float(CREST.high * 2).sub(at.y), falls)).mul(ON_SLOPE + 0.1);
  const ring = vec2(float(CREST.over).sub(over).div(RING_BALL).add(PENTAGON), atan(from.y, from.x.mul(side.x)).mul(TURNS));
  const crest = at.z.add(4).div(64).pow2().oneMinus().max(0.02).sqrt().mul(15).add(3);
  const down = at.x.add(clamp(at.x.div(4), -1, 1).mul(crest.sub(at.y).max(0)).mul(ON_SLOPE));
  const along = at.z.add(clamp(at.z.div(6), -1, 1).mul(float(18).sub(crest)).mul(ON_SLOPE));
  const spot = mix(ring, vec2(clamp(down.div(BACK_BALL), -LAST, LAST), along.div(BACK_BALL)), onBack);

  const sewn = Fn(() => {
    const here = spot.toVar();
    const wide = max(pixel.mul(0.5), 0.14).div(ball).toVar();
    const found = vec2(0).toVar();
    const rise = vec2(0).toVar();
    Loop(3, ({ i }) => {
      const aside = vec2(select(i.equal(0), 1, 0), select(i.equal(1), 1, 0)).toVar();
      const to = here.add(aside.mul(wide)).toVar();
      found.assign(panels(to.x, to.y).mul(ball));
      const high = smoothstep(0, ROUNDED, found.y).mul(PUFFED);
      rise.addAssign(select(i.equal(2), vec2(-1), aside).mul(high));
    });
    return vec4(found, rise.div(wide.mul(ball)));
  })().toVar();

  const slope = Fn(() => {
    const radial = vec3(from.x.div(far), 0, from.y.div(far)).toVar();
    const upRing = vec3(0, dot(normal, radial), 0).sub(radial.mul(normal.y));
    const aroundRing = vec3(radial.z.negate(), 0, radial.x).mul(side.x);
    const alongShell = (axis: V3, lean: F): V3 => axis.sub(normal.mul(lean)).div(lean.pow2().oneMinus().max(0.003).sqrt());
    const overBack = alongShell(vec3(1, 0, 0), normal.x);
    const alongBack = alongShell(vec3(0, 0, 1), normal.z);
    const up = mix(upRing, overBack, onBack);
    const around = mix(aroundRing, alongBack, onBack);
    return vec3(up.mul(sewn.z).add(around.mul(sewn.w)).mul(smoothstep(1.3, 0.45, pixel)));
  })();

  const soft = pixel.mul(0.6).add(0.05).toVar();
  const black = smoothstep(soft.negate(), soft, sewn.x);
  const thread = smoothstep(soft.add(SEAM), 0, min(sewn.y, zone.abs()));
  const seam = thread.mul(smoothstep(1.6, 0.4, pixel).mul(0.6).add(0.4));
  const leather = mix(vec3(0.8, 0.8, 0.77), vec3(0.013, 0.014, 0.016), black);
  const color = mix(leather, vec3(0.06, 0.06, 0.06), seam.mul(black.oneMinus()));

  const m = surfaces.live();
  m.colorNode = color;
  m.roughness = 0.42;
  m.clearcoat = 0.4;
  m.clearcoatRoughness = 0.24;
  m.normalNode = bent(normal, slope);
  m.emissiveNode = max(color.mul(LIFT), vec3(0.009)).mul(open).add(gloss(facing, levels.night).mul(0.35));
  return m;
};

export default soccer;
