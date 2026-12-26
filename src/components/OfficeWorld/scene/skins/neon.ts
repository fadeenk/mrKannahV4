import { abs, atan, clamp, cos, dot, exp, float, Fn, length, max, min, mix, round, sin, smoothstep, vec2, vec3 } from "three/tsl";
import { DUCT, gloss, type F, type MakeSkin, type V2, type V3 } from "./body";

/** Linear light of the tubes. */
const PINK = [1, 0.03, 0.34] as const;
const CYAN = [0.02, 0.62, 1] as const;
const AMBER = [1, 0.36, 0.03] as const;
const VIOLET = [0.38, 0.06, 1] as const;
const BULB = [1, 0.62, 0.25] as const;
/** Half the width of a tube, millimetres. */
const TUBE = 0.62;
/** Bulbs around a duct (a multiple of four, or the chase has a seam), and where they and the tube lie on its rim. */
const BULBS = 36;
const BULB_AT = 32.5;
const TUBE_AT = 28.9;

const segment = (p: V2, a: readonly [number, number], b: readonly [number, number]): F => {
  const along = [b[0] - a[0], b[1] - a[1]] as const;
  const from = p.sub(vec2(...a));
  const t = clamp(from.x.mul(along[0]).add(from.y.mul(along[1])).div(along[0] ** 2 + along[1] ** 2), 0, 1);
  return length(from.sub(vec2(...along).mul(t)));
};

/** Tubes of light and running bulbs on black lacquer. */
const neon: MakeSkin = ({ surfaces, levels, body, clock }) => {
  const { at, facing, open, pixel } = body;

  const light = Fn(() => {
    const p = vec2(at.x.abs(), at.z).toVar();
    const from = vec2(p.x.sub(DUCT.x), p.y.abs().sub(DUCT.z)).toVar();
    const far = from.length().toVar();
    const rear = smoothstep(-2, 2, p.y).toVar();
    const seen = vec3(0).toVar();
    const thin = max(pixel.mul(0.62), TUBE).toVar();
    // The light spreads where a tube is thinner than a pixel.
    const kept = float(TUBE).div(thin).toVar();

    /** A tube: a white core, its colour around it, and its shine on the lacquer. */
    const tube = (distance: F, color: V3, power: F): void => {
      const d = distance.toVar();
      const core = smoothstep(thin.mul(1.25), thin.mul(0.45), d).mul(kept).toVar();
      const near = exp(d.mul(-0.95)).mul(0.36);
      const wide = exp(d.mul(-0.24)).mul(0.05);
      const heart = smoothstep(thin.mul(0.8), 0, d).mul(0.34);
      seen.addAssign(color.add(heart).mul(core.mul(2.6).add(near).add(wide)).mul(power));
    };

    // A soft pulse that runs along a tube; the tube never goes dark.
    const run = (along: F, speed: number, count: number): F => {
      const wave = cos(along.mul(count).sub(clock.mul(speed)).mul(Math.PI * 2)).mul(0.5).add(0.5);
      return wave.max(0).pow(3).mul(1.05).add(0.5);
    };

    const around = atan(from.y.mul(p.y.sign()), from.x).div(Math.PI * 2).toVar();
    const ring = mix(vec3(...CYAN), vec3(...PINK), rear);
    tube(abs(far.sub(TUBE_AT)), ring, run(around, 0.34, 2));

    // Bulbs in a chase of four: the light goes from one to the next without a hard step.
    const place = around.mul(BULBS).toVar();
    const nearest = round(place).toVar();
    const angle = place.sub(nearest).div(BULBS).mul(Math.PI * 2 * BULB_AT);
    const bulb = length(vec2(angle, far.sub(BULB_AT))).toVar();
    const lit = cos(nearest.div(4).sub(clock.mul(0.5)).mul(Math.PI * 2)).mul(0.5).add(0.5).pow2().mul(1.05).add(0.12);
    const size = max(pixel.mul(0.7), 0.85).toVar();
    const shows = smoothstep(size.mul(1.2), size.mul(0.5), bulb).mul(float(0.85).div(size).pow2());
    // They leave the back to the lines and the arrows.
    const outside = smoothstep(0.34, 0.16, dot(from.div(far), vec2(1, p.y.sign())).mul(-Math.SQRT1_2));
    seen.addAssign(vec3(...BULB).mul(shows.mul(2.2).add(exp(bulb.mul(-0.8)).mul(0.2))).mul(lit).mul(outside));

    // A line runs from the nose around the canopy and meets itself behind it.
    const line = min(
      min(min(segment(p, [0, -50], [5.6, -38]), segment(p, [5.6, -38], [8.4, -28])), segment(p, [8.4, -28], [13.8, -14])),
      min(segment(p, [13.8, -14], [7.4, 22]), segment(p, [7.4, 22], [0, 35.5])),
    );
    tube(line, mix(vec3(...CYAN), vec3(...VIOLET), smoothstep(-50, 10, p.y)), run(p.y.div(86), 0.42, 1));

    // Arrows on the tail light up one after the other.
    for (let k = 0; k < 3; k++) {
      const z = 41.5 + k * 5.2;
      const power = cos(clock.mul(0.55).sub(k / 3).mul(Math.PI * 2)).mul(0.5).add(0.5).pow2().mul(1.25).add(0.16);
      tube(segment(p, [0, z + 3], [5.6 - k * 0.5, z - 2]), vec3(...AMBER), power);
    }

    // A star with eight points on each wing.
    const s = vec2(p.x.sub(27.5), p.y);
    const slice = Math.PI / 4;
    const a = atan(s.y, s.x);
    const spoke = round(a.div(slice)).toVar();
    const folded = a.sub(spoke.mul(slice));
    const r = s.length();
    const long = mix(float(4.2), float(7.8), spoke.abs().mod(2).oneMinus());
    const q = vec2(r.mul(cos(folded)), r.mul(sin(folded)));
    const ray = length(vec2(q.x.sub(clamp(q.x, 1.5, long)), q.y));
    const burst = sin(clock.mul(Math.PI * 2 * 0.33).add(spoke.mul(slice * 2))).mul(0.35).add(0.75);
    tube(ray, mix(vec3(...PINK), vec3(...AMBER), smoothstep(1, 7, r)), burst);
    return seen;
  })();

  const m = surfaces.live();
  m.color.setRGB(0.006, 0.004, 0.011);
  m.roughness = 0.32;
  m.clearcoat = 1;
  m.clearcoatRoughness = 0.04;
  const rim = facing.oneMinus().pow(4).mul(vec3(0.16, 0.02, 0.24)).mul(0.5);
  m.emissiveNode = light.mul(open.mul(0.4).add(0.6)).add(rim).add(gloss(facing, levels.night).mul(0.7));
  return m;
};

export default neon;
