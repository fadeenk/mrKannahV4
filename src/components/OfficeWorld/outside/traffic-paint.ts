import type { Texture } from "three";
import type { Node } from "three/webgpu";
import { abs, atan, cos, dot, exp, float, floor, Fn, fract, fwidth, If, ivec2, max, min, mix, sin, smoothstep, step, texture, textureLoad, vec2, vec3 } from "three/tsl";
import type { Levels } from "../render/levels";
import { dayGlow, streetGlow, SUNLIGHT, type CityShade } from "./city-light";
import { CITY_SUN } from "./city-map.ts";
import { hazeColor } from "./sky";
import { lampLight } from "./streets";
import { PARTS, SKIN, STYLE } from "./traffic-models.ts";
import { LAMP } from "./traffic-roads.ts";
import { weatherOf } from "./weather";

/** What one sees of a car at a pixel: windows, gaps, lamps and wheels are drawn here, on the plain shapes of traffic-models.ts. */

type F = Node<"float">;
type V3 = Node<"vec3">;

const SUN = vec3(...CITY_SUN);
export const HEAD = vec3(1, 0.93, 0.8);
export const TAIL = vec3(1, 0.04, 0.018);
export const AMBER = vec3(1, 0.4, 0.03);

/** Texels in a line of the picture that holds the models: a long row goes on in the next line. */
export const LINE = 1024;
export type ModelPicture = { picture: Texture; lines: number };
export const texelOf = ({ lines }: ModelPicture, at: Node<"int">, look: Node<"int">): Node<"ivec2"> => ivec2(at.bitAnd(LINE - 1), look.mul(lines).add(at.shiftRight(10)));

export type Seen = {
  look: Node<"int">;
  color: V3;
  seed: F;
  /** Metres from the middle of the car, or from the axle for a wheel, before anything turns. */
  local: V3;
  skin: F;
  /** Around the body, from 0 at the sill to 1 on the middle line of its top. */
  round: F;
  world: V3;
  n: V3;
  ray: V3;
  /** How much sky the houses leave it, and the sun. */
  open: F;
  inSun: F;
  /** Lamps of the street, and the light of the dragon. */
  lamps: V3;
  own: V3;
  /** 0 parked, 1 with the engine on, 2 with the foot on the brake; m/s; which indicators burn. */
  run: F;
  speed: F;
  blinkLeft: F;
  blinkRight: F;
};

export function carLight(levels: Levels, shade: CityShade, models: ModelPicture, it: Seen): V3 {
  const { night } = levels;
  const weather = weatherOf(levels);
  return Fn(() => {
    const part = (k: number): Node<"vec4"> => textureLoad(models.picture, ivec2(k, it.look.mul(models.lines))).toVar();
    const local = it.local.toVar();
    // All slopes are taken here, before the shader branches.
    const wide = fwidth(local).mul(0.55).add(0.001).toVar();
    const soft = fwidth(it.round).mul(0.55).add(0.002).toVar();
    /** An old car has lost the shine of what lies in the sun, in patches. */
    const tired = smoothstep(0.35, 0.65, texture(shade.clouds, local.xz.mul(0.21).add(it.seed.mul(7))).level(float(1)).g).toVar();
    const [x, y, z] = [abs(local.x).toVar(), local.y, local.z];
    const n = it.n.normalize().toVar();
    const isSkin = (skin: number): Node<"bool"> => abs(it.skin.sub(skin)).lessThan(0.5);

    const past = (v: F, edge: F | number, soft: F): F => {
      const at = typeof edge === "number" ? float(edge) : edge;
      return smoothstep(at.sub(soft), at.add(soft), v);
    };
    /** 1 between two places, with an edge as soft as the pixel. */
    const band = (v: F, low: F | number, high: F | number, soft: F): F => past(v, low, soft).mul(past(v, high, soft).oneMinus());
    /** A line: thinner than a pixel it keeps its place and loses its strength. */
    const line = (d: F, half: number, soft: F): F => smoothstep(soft.add(half), max(float(half).sub(soft), 0), abs(d)).mul(min(float(half * 1.4).div(soft), 1));

    const albedo = it.color.toVar();
    /** How much of a mirror it is seen from straight ahead, how clear that mirror is, and how much light passes on into it. */
    const gloss = float(0.045).toVar();
    const clear = float(1).toVar();
    const light = vec3(0).toVar();
    const isGlass = float(0).toVar();
    const saloon = float(0).toVar();
    const ground = vec3(0.022, 0.023, 0.025);
    const plastic = (much: F): void => {
      albedo.assign(mix(albedo, ground, much));
      gloss.assign(mix(gloss, 0.03, much));
      clear.assign(mix(clear, 0.15, much));
    };
    const chrome = (much: F): void => {
      albedo.assign(mix(albedo, vec3(0.3, 0.31, 0.32), much));
      gloss.assign(mix(gloss, 0.5, much));
    };
    const on = min(it.run, 1).toVar();
    const brake = max(it.run.sub(1), 0).toVar();

    If(isSkin(SKIN.tub), () => {
      const size = part(PARTS.size);
      const line2 = part(PARTS.roofLine);
      const doors = part(PARTS.doors);
      const heads = part(PARTS.heads);
      const tails = part(PARTS.tails);
      const wheels = part(PARTS.wheels);
      const grille = part(PARTS.grille);
      const [half, broad, sill, belt, style] = [size.x, size.y, size.z, size.w, tails.w];
      const isOld = step(abs(style.sub(STYLE.old)), 0.5).toVar();
      const isBus = step(abs(style.sub(STYLE.bus)), 0.5).toVar();
      const isTaxi = step(abs(style.sub(STYLE.taxi)), 0.5).toVar();
      const isTrade = step(abs(style.sub(STYLE.trade)), 0.5).toVar();
      const side = smoothstep(0.64, 0.52, it.round).toVar();
      const isTop = float(1).sub(side);
      const [ahead, behind] = [half.sub(z).toVar(), z.add(half).toVar()];

      const worn = tired.mul(isTop).mul(isOld).toVar();
      albedo.assign(mix(albedo, albedo.mul(0.75).add(vec3(0.08, 0.076, 0.068)), worn.mul(0.5)));
      clear.assign(mix(clear, 0.35, isOld.mul(worn.mul(0.6).add(0.3))));

      // Stripes that only the bus and the taxi of this city have.
      albedo.assign(mix(albedo, vec3(0.74, 0.7, 0.62), band(y, sill.add(0.36), belt.sub(0.14), wide.y).mul(isBus).mul(side)));
      const checks = step(0.5, fract(z.mul(2.4))).mul(mix(1, 0.5, smoothstep(0.02, 0.16, wide.z)));
      albedo.assign(mix(albedo, ground, band(y, 0.7, 0.79, wide.y).mul(side).mul(isTaxi).mul(checks).mul(0.92)));

      // Gaps between the doors, the bonnet and the boot.
      const tall = band(y, sill.add(0.13), belt.add(0.1), wide.y).mul(side).mul(float(1).sub(isBus.mul(0.6)));
      const gaps = line(z.sub(doors.x), 0.006, wide.z).add(line(z.sub(doors.y), 0.006, wide.z)).add(line(z.sub(doors.z), 0.006, wide.z)).mul(tall).toVar();
      gaps.addAssign(line(y.sub(sill.add(0.13)), 0.006, wide.y).mul(band(z, doors.z, doors.x, wide.z)).mul(side));
      const inBonnet = step(line2.x.sub(0.05), z).mul(step(0.1, ahead));
      const inBoot = step(z, line2.w).mul(step(0.1, behind)).mul(float(1).sub(isTrade));
      gaps.addAssign(line(x.sub(broad.mul(0.78)), 0.006, wide.x).mul(max(inBonnet, inBoot)).mul(isTop));
      gaps.addAssign(line(ahead.sub(0.13), 0.007, wide.z).mul(isTop).mul(step(x, broad.mul(0.8))));
      // The doors at the back of a van, and the flap of a pickup.
      gaps.addAssign(line(x, 0.007, wide.x).mul(isTrade).mul(step(behind, 0.1)));
      gaps.addAssign(line(y.sub(sill.add(0.3)), 0.007, wide.y).mul(step(behind, 0.12)).mul(step(x, broad.mul(0.86))));
      albedo.mulAssign(float(1).sub(gaps.min(1).mul(0.85)));
      gloss.mulAssign(float(1).sub(gaps.min(1).mul(0.7)));
      // A crease along the side that the light breaks on.
      n.assign(n.add(vec3(0, 1, 0).mul(smoothstep(0.05, 0, abs(y.sub(belt.sub(0.2)))).mul(0.16).sub(smoothstep(0.06, 0, abs(y.sub(belt.sub(0.27)))).mul(0.14))).mul(side).mul(float(1).sub(isBus))).normalize());

      const handle = (at: F): F => band(z, at.add(0.07), at.add(0.23), wide.z).mul(band(y, belt.sub(0.165), belt.sub(0.135), wide.y)).mul(side).mul(float(1).sub(isBus));
      const handles = handle(doors.y).add(handle(doors.z)).min(1);
      albedo.mulAssign(float(1).sub(handles.mul(0.45)));
      chrome(handles.mul(isOld).mul(0.8));

      // Trim: the lower edge, the lips of the arches, the frame of the windows.
      const rim = (axle: F): F => {
        const d = vec2(z.sub(axle), y.sub(wheels.z)).length();
        return smoothstep(wheels.w.add(mix(0.012, 0.05, step(0.375, wheels.z))).add(wide.y), wheels.w.add(mix(0.012, 0.05, step(0.375, wheels.z))).sub(wide.y), d);
      };
      const lower = smoothstep(sill.add(0.085).add(wide.y), sill.add(0.085).sub(wide.y), y);
      plastic(max(max(rim(wheels.x), rim(wheels.y)).mul(side), lower).mul(0.95));
      plastic(line(y.sub(belt.sub(0.005)), 0.012, wide.y).mul(side).mul(band(z, line2.w, line2.x, wide.z)).mul(0.85));

      // The bed of a pickup has a dark lining: its walls look inward.
      const inBed = step(it.round, 0.98).mul(step(0.72, it.round)).mul(step(y, belt.sub(0.05))).mul(step(z, line2.w)).mul(step(0.1, behind));
      plastic(max(inBed, step(0.79, it.round).mul(step(y, belt.sub(0.2))).mul(step(z, line2.w)).mul(step(0.1, behind))).mul(isTop).mul(0.8));

      // The face.
      const front = step(ahead, 0.1).toVar();
      const chin = band(y, sill.add(0.06), sill.add(0.17), wide.y).mul(step(x, broad.mul(0.72))).mul(front);
      const grid = band(y, grille.x, grille.y, wide.y).mul(smoothstep(grille.z.add(wide.x), grille.z.sub(wide.x), x)).mul(front).toVar();
      plastic(max(chin, grid));
      const bars = step(0.6, fract(y.mul(18))).mul(smoothstep(0.05, 0.02, wide.y)).add(smoothstep(0.02, 0.05, wide.y).mul(0.4));
      chrome(grid.mul(bars).mul(mix(0.35, 0.9, isOld)));
      const bumper = band(y, sill.add(0.16), sill.add(0.3), wide.y).mul(max(front, step(behind, 0.1))).mul(isOld);
      chrome(bumper);

      const slant = ahead.mul(float(1).sub(isOld).sub(isTrade.mul(0.5))).max(0);
      const lens = band(y, heads.x.add(slant.mul(0.12)), heads.y.add(slant.mul(0.17)), wide.y).mul(past(x, heads.z, wide.x)).mul(smoothstep(mix(0.36, 0.16, isOld), mix(0.32, 0.13, isOld), ahead)).toVar();
      // The indicator sits at the outer end of the lamp.
      const signal = lens.mul(max(smoothstep(0.25, 0.29, ahead).mul(side), isOld.mul(past(x, broad.mul(0.84), wide.x)))).toVar();
      albedo.assign(mix(albedo, vec3(0.42, 0.44, 0.47), lens));
      // The mirror in the lamp is bright in its middle and dark around it.
      const bowl = smoothstep(0.1, 0.05, vec2(x.sub(heads.z.add(0.13)), y.sub(heads.x.add(heads.y).mul(0.5))).length());
      albedo.assign(mix(albedo, vec3(0.08, 0.085, 0.09), lens.mul(float(1).sub(bowl)).mul(0.7)));
      albedo.assign(mix(albedo, vec3(0.5, 0.2, 0.03), signal.mul(mix(0.35, 0.85, isOld))));
      gloss.assign(mix(gloss, 0.12, lens));

      const wrap = smoothstep(mix(0.34, 0.1, isOld), mix(0.3, 0.08, isOld), behind);
      const rear = band(y, tails.x, tails.y, wide.y).mul(past(x, tails.z, wide.x)).mul(wrap).toVar();
      const middle = tails.x.add(tails.y).mul(0.5);
      // Many new cars have a line of light from one lamp to the other.
      const bar = band(y, middle.sub(0.02), middle.add(0.02), wide.y).mul(step(x, tails.z)).mul(step(behind, 0.1)).mul(step(0.62, it.seed)).mul(step(style, 0.5));
      const lamp = max(rear, bar).toVar();
      const amber = rear.mul(smoothstep(tails.x.add(tails.y.sub(tails.x).mul(0.3)).add(wide.y), tails.x.add(tails.y.sub(tails.x).mul(0.3)).sub(wide.y), y)).toVar();
      albedo.assign(mix(albedo, mix(vec3(0.26, 0.012, 0.01), vec3(0.42, 0.13, 0.02), amber), lamp));
      gloss.assign(mix(gloss, 0.08, lamp));

      // Plates without words: a pale field, darker where the number would be.
      const plate = (at: F): F => band(y, at, at.add(0.14), wide.y).mul(smoothstep(float(0.155).add(wide.x), float(0.155).sub(wide.x), x));
      const plates = plate(sill.add(0.16)).mul(front).add(plate(tails.x.sub(mix(0.2, 0.02, step(0.5, isOld.add(isTrade))))).mul(step(behind, 0.1))).min(1).toVar();
      albedo.assign(mix(albedo, vec3(0.62, 0.62, 0.58).mul(mix(1, 0.62, smoothstep(0.125, 0.08, x))), plates));
      clear.mulAssign(float(1).sub(plates.mul(0.8)));

      // Light leaves a lamp straight ahead: whoever looks at its top, or from the side, sees only a rest of it.
      const [forward, backward] = [smoothstep(0.12, 0.02, ahead).mul(0.98).add(0.02), smoothstep(0.12, 0.02, behind).mul(0.75).add(0.25)];
      light.addAssign(HEAD.mul(lens).mul(float(1).sub(signal)).mul(bowl.mul(0.8).add(0.2)).mul(forward).mul(mix(0.5, 8, night)).mul(on));
      light.addAssign(TAIL.mul(max(rear, bar.mul(0.45))).mul(float(1).sub(amber.mul(0.8))).mul(backward).mul(mix(0.1, 1.5, night).add(brake.mul(mix(2.6, 5.5, night)))).mul(on));
      const blink = mix(it.blinkRight, it.blinkLeft, step(0, local.x));
      light.addAssign(AMBER.mul(max(signal, amber)).mul(blink).mul(mix(3.2, 5, night)));

      // The road takes the light from the lowest parts, and leaves its dust there.
      const dust = smoothstep(0.75, 0.25, y).mul(0.28).mul(isOld.mul(0.6).add(0.5));
      albedo.assign(mix(albedo, vec3(0.3, 0.23, 0.16), dust.mul(float(1).sub(lamp)).mul(float(1).sub(lens))));
      clear.mulAssign(float(1).sub(dust));
    })
      .ElseIf(isSkin(SKIN.cabin), () => {
        const size = part(PARTS.size);
        const line2 = part(PARTS.roofLine);
        const doors = part(PARTS.doors);
        const heads = part(PARTS.heads);
        const style = part(PARTS.tails).w;
        const [belt, roof] = [size.w, heads.w];
        const isBus = step(abs(style.sub(STYLE.bus)), 0.5).toVar();
        const isTrade = step(abs(style.sub(STYLE.trade)), 0.5).toVar();
        const isOld = step(abs(style.sub(STYLE.old)), 0.5).toVar();
        const isSide = step(it.round, 0.5).toVar();
        const [tf, tr] = [line2.x.sub(z).div(line2.x.sub(line2.y)).toVar(), z.sub(line2.w).div(line2.z.sub(line2.w)).toVar()];
        const softT = wide.z.div(line2.x.sub(line2.y)).toVar();

        const worn = tired.mul(float(1).sub(isSide)).mul(isOld).toVar();
        albedo.assign(mix(albedo, albedo.mul(0.72).add(vec3(0.08, 0.076, 0.068)), worn.mul(0.55)));
        clear.assign(mix(clear, 0.35, isOld.mul(worn.mul(0.6).add(0.3))));

        // The windows of the sides end under the line of the roof and at the pillars.
        const top = belt.add(roof.sub(belt).mul(min(min(tf, tr), 1))).toVar();
        const window = past(y, belt.add(0.025), wide.y).mul(past(top.sub(y), mix(0.095, 0.3, isBus), wide.y.add(wide.z.mul(0.6)))).mul(past(z, doors.w, wide.z)).mul(isSide).toVar();
        const posts = line(z.sub(doors.y), 0.045, wide.z).add(line(z.sub(doors.z), 0.035, wide.z)).min(1);
        const busPosts = smoothstep(0.44, 0.47, abs(fract(z.div(1.52)).sub(0.5))).mul(smoothstep(0.5, 0.2, wide.z)).add(smoothstep(0.2, 0.5, wide.z).mul(0.1));
        const pane = window.mul(float(1).sub(mix(posts, busPosts, isBus))).toVar();
        const isFront = step(line2.y.sub(0.02), z).toVar();
        const isRear = step(z, line2.z.add(0.02)).toVar();
        const inEdge = past(it.round, 0.63, soft).toVar();
        const screen = band(tf, 0.07, 0.94, softT).mul(isFront).mul(inEdge).toVar();
        const back = band(tr, 0.12, 0.88, softT).mul(isRear).mul(inEdge).mul(float(1).sub(isTrade.mul(0.92))).toVar();
        const pane2 = max(screen, back).mul(float(1).sub(isSide)).toVar();
        // Some have a roof of dark glass.
        const hatch = band(z, line2.z.add(0.3), line2.y.sub(0.22), wide.z).mul(past(it.round, 0.74, soft)).mul(float(1).sub(isSide)).mul(step(0.58, fract(it.seed.mul(41)))).mul(step(style, 0.5));
        isGlass.assign(max(max(pane, pane2), hatch));
        plastic(window.mul(float(1).sub(pane)).mul(0.92));
        // Rubber around the glass.
        plastic(band(tf, 0.02, 0.99, softT).mul(isFront).mul(float(1).sub(isSide)).mul(float(1).sub(screen)).mul(0.6));

        // Behind the glass it is dark: seats and a shelf show a little, and more light falls in from above.
        const seat = smoothstep(0.17, 0.12, abs(x.sub(0.37))).mul(band(tf, 0.62, 0.86, softT.add(0.02))).mul(isFront);
        const shelf = band(tf, 0.06, 0.2, softT.add(0.02)).mul(isFront);
        const inside = vec3(0.016, 0.017, 0.019).add(vec3(0.04, 0.037, 0.033).mul(seat.add(shelf.mul(0.6)))).mul(mix(1, 0.6, pane));
        albedo.assign(mix(albedo, inside, isGlass));
        gloss.assign(mix(gloss, 0.075, isGlass));
        clear.assign(mix(clear, 1, isGlass));
        // The saloon of a bus: lamps under its roof, seats along the windows, and somebody on a few of them.
        const seatAt = z.div(0.76).toVar();
        const inSeat = fract(seatAt).sub(0.5).toVar();
        const taken = step(0.62, fract(sin(floor(seatAt).mul(12.99).add(it.seed.mul(37)).add(step(0, local.x).mul(5))).mul(4375.5)));
        const seatBack = smoothstep(0.3, 0.25, abs(inSeat)).mul(smoothstep(1.62, 1.55, y));
        const head = smoothstep(0.15, 0.12, vec2(inSeat.mul(0.76), y.sub(1.78)).length());
        const body = smoothstep(0.24, 0.19, abs(inSeat.mul(0.76))).mul(smoothstep(1.66, 1.6, y));
        const dark = max(seatBack, max(head, body).mul(taken)).mul(smoothstep(0.3, 0.12, wide.z)).toVar();
        const lampsIn = smoothstep(1.2, 2.55, y).mul(0.75).add(0.28);
        saloon.assign(max(pane, pane2).mul(isBus).mul(lampsIn).mul(float(1).sub(dark.mul(0.72))));
        // The number of a bus, as a warm field without words.
        const sign = band(tf, 0.72, 0.98, softT).mul(isFront).mul(step(x, 0.8)).mul(isBus).mul(float(1).sub(isSide));
        light.addAssign(vec3(1.2, 0.5, 0.06).mul(sign).mul(mix(0.5, 1.4, night)).mul(on));
      })
      .ElseIf(isSkin(SKIN.wheel), () => {
        const wheels = part(PARTS.wheels);
        const style = part(PARTS.tails).w;
        const plain = step(abs(style.sub(STYLE.trade)), 0.5).add(step(abs(style.sub(STYLE.bus)), 0.5)).min(1).toVar();
        const r = vec2(y, z).length().div(wheels.z).toVar();
        const blur = max(wide.y, wide.z).div(wheels.z).toVar();
        const turn = atan(y, z);
        const count = mix(5, 10, step(0.5, fract(it.seed.mul(23))));
        const spoke = smoothstep(-0.25, 0.25, cos(turn.mul(count)).sub(r.mul(0.9).sub(0.25)));
        // A fast wheel is a blur, and a far one is grey.
        const spokes = mix(mix(spoke, 0.55, smoothstep(2.5, 7, it.speed)), 0.55, smoothstep(0.12, 0.3, blur));
        const metal = max(max(mix(spokes, 0.9, plain), smoothstep(0.24, 0.2, r)), smoothstep(0.58, 0.61, r)).mul(smoothstep(float(0.69).add(blur), float(0.69).sub(blur), r)).mul(step(0.5, it.round)).toVar();
        albedo.assign(mix(vec3(0.02, 0.02, 0.021), mix(vec3(0.42, 0.43, 0.45), vec3(0.06, 0.062, 0.066), step(0.72, fract(it.seed.mul(61)))), metal));
        gloss.assign(mix(0.02, 0.25, metal));
        clear.assign(mix(0.1, 0.6, metal));
      })
      .Else(() => {
        const [black, white, sign, metal, board, load] = [SKIN.dark, SKIN.white, SKIN.sign, SKIN.metal, SKIN.board, SKIN.load].map((skin) => step(abs(it.skin.sub(skin)), 0.5));
        plastic(black);
        // A box of thin walls shows its ribs and the dust of the road.
        const ribs = line(fract(z.div(0.62)).sub(0.5).mul(0.62), 0.012, wide.z).mul(0.28).mul(step(1.1, x));
        albedo.assign(mix(albedo, vec3(0.62, 0.62, 0.59).mul(float(1).sub(ribs)).mul(smoothstep(0.7, 1.9, y).mul(0.12).add(0.88)), white));
        chrome(metal);
        albedo.assign(mix(albedo, vec3(0.7, 0.55, 0.2), sign));
        const stripe = smoothstep(0.05, 0.03, abs(x.sub(0.18))).max(smoothstep(0.04, 0.02, abs(z.add(0.2)).sub(0.1)));
        albedo.assign(mix(albedo, mix(vec3(0.82, 0.78, 0.66), vec3(0.75, 0.16, 0.06), stripe), board));
        albedo.assign(mix(albedo, vec3(0.42, 0.13, 0.05), load));
        clear.assign(mix(clear, 0.25, max(white, load)));
        light.addAssign(vec3(1.45, 1.02, 0.46).mul(sign).mul(mix(0.25, 1, night)));
      });

    // A flat sky, seen from above at a low sun: what a car shows is mostly what stands around it.
    const cosine = dot(it.ray, n).negate().max(0.02).toVar();
    const slant = float(1).sub(cosine).max(0).pow(5);
    const mirror = gloss.add(slant.mul(float(0.9).sub(gloss)).mul(clear.mul(0.8).add(0.1))).toVar();
    const bounce = it.ray.reflect(n).toVar();
    const low = smoothstep(0.05, 0.75, y).mul(0.6).add(0.4);
    // What faces the road is in the car's own shade.
    const dim = mix(low, 1, step(0.5, abs(it.skin.sub(SKIN.tub)).min(1))).mul(mix(1, 0.3, smoothstep(0.1, 0.6, n.y.negate()))).toVar();

    // By day. In the mirror stand the houses of the street, the haze over them, and a sky with clouds.
    const turnAt = atan(bounce.x, bounce.z);
    const roofs = sin(turnAt.mul(9)).mul(0.05).add(sin(turnAt.mul(23).add(1)).mul(0.035)).add(float(1).sub(it.open).mul(0.4)).add(0.12);
    const above = mix(vec3(0.7, 0.76, 0.82), vec3(0.15, 0.26, 0.47), smoothstep(0.02, 0.75, bounce.y)).toVar();
    const cloud = smoothstep(0.48, 0.7, texture(shade.clouds, bounce.xz.div(bounce.y.max(0.12)).mul(0.055).add(weather.clock.mul(0.0011))).level(float(2)).r);
    above.assign(mix(above, vec3(0.95, 0.94, 0.92), cloud.mul(0.7).mul(smoothstep(0.05, 0.3, bounce.y))));
    const street = mix(vec3(0.1, 0.095, 0.09), vec3(0.42, 0.35, 0.29), smoothstep(-0.12, 0.04, bounce.y)).mul(it.inSun.mul(0.45).add(0.55));
    const mirrored = mix(street, above, smoothstep(roofs.sub(0.04), roofs.add(0.04), bounce.y));
    const toSun = dot(bounce, SUN).toVar();
    const glint = exp(toSun.sub(1).mul(1500)).mul(16).add(exp(toSun.sub(1).mul(170)).mul(1.3)).mul(clear).add(exp(toSun.sub(1).mul(24)).mul(0.22).mul(gloss.mul(1.4).add(0.25)));
    const sunny = SUNLIGHT.mul(max(dot(n, SUN), 0)).mul(it.inSun).add(dayGlow(n, it.open).mul(1.1)).add(vec3(0.1, 0.09, 0.08));
    const day = albedo.mul(sunny).mul(dim).add(mirrored.mul(mirror)).add(SUNLIGHT.mul(glint).mul(it.inSun)).toVar();

    // At night. The lamps of the street hang high: each runs over the roof and the bonnet as the car passes under it.
    const nightly = vec3(0.02, 0.018, 0.024).mul(n.y.mul(0.5).add(0.6)).mul(it.open).add(streetGlow(y.max(0)).mul(0.42)).add(it.lamps.mul(n.y.max(0).mul(0.5).add(0.18))).add(it.own);
    const hit = it.world.xz.add(bounce.xz.mul(float(LAMP.high).div(bounce.y.max(0.08)).min(60)));
    const pool = lampLight(hit).mul(step(0.08, bounce.y)).toVar();
    const bulb = pool.mul(pool.mul(pool)).mul(0.12).add(pool.mul(0.12));
    const sheen = hazeColor(levels, bounce).mul(0.85).add(vec3(0.02, 0.016, 0.012)).add(bulb.mul(clear)).mul(mirror).mul(mix(1, 1.35, weather.wet));
    const dark = albedo.mul(nightly).mul(dim).add(sheen).toVar();

    // The lit saloon of a bus.
    dark.addAssign(vec3(1, 0.78, 0.5).mul(saloon).mul(on));
    return mix(day, dark, night).add(light);
  })();
}
