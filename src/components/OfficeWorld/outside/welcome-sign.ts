import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace, type Texture } from "three";
import { Mesh, MeshBasicNodeMaterial, type Node } from "three/webgpu";
import { abs, attribute, cameraPosition, clamp, cos, dFdx, dFdy, dot, float, floor, Fn, max, min, mix, normalize, positionGeometry, positionWorld, sin, smoothstep, step, texture, vec2, vec3, vec4 } from "three/tsl";
import type { Levels } from "../render/levels";
import { pixelAt } from "../render/pixel-size";
import { airTo, cloudShade, dayGlow, streetGlow, SUNLIGHT } from "./city-light";
import { CITY_SUN } from "./city-map.ts";
import { STREET_Y } from "./layout.ts";
import { hash2 } from "./rooms";
import { BACK_BLUE, BACK_RED, discLetter, FRONT_BLUE, FRONT_RED, MAKER, strokesOf, type Spot, type Word } from "./sign-letters.ts";
import { AROUND, BULBS, MARK, PART, SHEET, SIGN, signPlan } from "./sign-plan.ts";
import { skyLight } from "./sky";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

/** Width of the sheet of letters, pixels, and of the soft edge of each letter on it. */
const SHEET_PX = 1536;
const SOFT = 4;
/** One bulb in so many is dim, and the seconds after which the next one is. */
const CHASE = { every: 4, step: 0.95 } as const;
/** How much of its small field the maker's name covers. */
const MARK_MEAN = 0.42;

/**
 * Writes a word with its (0, 0) at a pixel of the sheet, with an edge that fades evenly: the shader can make that as
 * sharp as any screen. In pixels, because a canvas rounds the ends of a line by the size it has before a transform.
 */
function write(pen: CanvasRenderingContext2D, word: Word, [x0, y0]: Spot, sharp: number): void {
  const STEPS = 8;
  const { at: [, y], high, script } = word;
  const strokes = strokesOf(word, 8);
  pen.lineCap = script ? "round" : "butt";
  pen.lineJoin = script ? "round" : "miter";
  pen.globalAlpha = 1 / STEPS;
  for (let k = 0; k < STEPS; k++) {
    const thick = word.thick + ((((k + 0.5) / STEPS) * 2 - 1) * SOFT) / sharp;
    pen.save();
    pen.beginPath();
    const reach = (high + thick) / 2;
    if (!script) {
      pen.rect(0, y0 - (y + reach) * sharp, SHEET_PX, reach * 2 * sharp);
      pen.clip();
      pen.beginPath();
    }
    pen.lineWidth = thick * sharp;
    for (const { spots, cut } of strokes) {
      // A brush ends square to its stroke, so it runs past a level cut, and the field above cuts it.
      const past = (end: number, next: number): Spot => {
        const [[ax, ay], [bx, by]] = [spots[next], spots[end]];
        const far = thick / Math.hypot(bx - ax, by - ay);
        return [bx + (bx - ax) * far, by + (by - ay) * far];
      };
      const last = spots.length - 1;
      spots.forEach((spot, i) => {
        const [px, py] = i === 0 && cut[0] ? past(0, 1) : i === last && cut[1] ? past(last, last - 1) : spot;
        const [x, down] = [x0 + px * sharp, y0 - py * sharp];
        if (i === 0) pen.moveTo(x, down);
        else pen.lineTo(x, down);
      });
      if (Math.hypot(spots[0][0] - spots[last][0], spots[0][1] - spots[last][1]) < 1e-6) pen.closePath();
    }
    pen.stroke();
    pen.restore();
  }
}

/** The letters as masks: red has the red ones and the maker's name, green the blue ones. */
function letters(): CanvasTexture {
  const canvas = document.createElement("canvas");
  const sharp = SHEET_PX / SHEET.wide;
  [canvas.width, canvas.height] = [SHEET_PX, Math.round(SHEET.high * sharp)];
  const pen = canvas.getContext("2d");
  if (pen) {
    pen.fillStyle = "#000";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    // One mask must not wipe out another where they lie over each other.
    pen.globalCompositeOperation = "lighter";
    const all = (color: string, words: readonly Word[], x: number, y: number, times = 1): void => {
      pen.strokeStyle = color;
      for (const word of words) write(pen, word, [x * sharp, y * sharp], sharp * times);
    };
    const [front, row, back] = [SHEET.panel / 2, SHEET.panel + SHEET.disc / 2, SHEET.panel * 1.5 + SHEET.disc];
    all("#f00", FRONT_RED, SHEET.wide / 2, front);
    all("#0f0", FRONT_BLUE, SHEET.wide / 2, front);
    all("#f00", BACK_RED, SHEET.wide / 2, back);
    all("#0f0", BACK_BLUE, SHEET.wide / 2, back);
    [..."WELCOME"].forEach((letter, i) => all("#f00", [discLetter(letter)], (i + 0.5) * SHEET.disc, row));
    all("#f00", [{ ...MAKER, at: [0, 0] }], MARK.x, MARK.y, MARK.times);
  }
  const sheet = new CanvasTexture(canvas);
  sheet.colorSpace = NoColorSpace;
  sheet.minFilter = LinearMipmapLinearFilter;
  sheet.anisotropy = 8;
  return sheet;
}

/** The famous roadside sign: painted metal and round lamps by day, neon and lit panels at night. */
export function buildWelcomeSign(levels: Levels, clouds: Texture): { mesh: Mesh; sheet: Texture } {
  const sheet = letters();
  const { clock } = weatherOf(levels);
  const m = new MeshBasicNodeMaterial();
  m.name = "Welcome sign";

  const kindOf = attribute<"vec4">("glow", "vec4").w;
  const normal = attribute<"vec4">("normal", "vec4").xyz;
  /** Metres of the sign in one pixel. */
  const pixel = (at: V3): F => pixelAt(at.sub(cameraPosition).length()).div(SIGN.scale);

  // From far away a bulb would be smaller than a pixel, so there it swells.
  const swell = pixel(positionGeometry).mul(1.1).sub(0.037).clamp(0, 0.03).mul(SIGN.scale);
  const isBulb = step(PART.bulb - 0.5, kindOf).mul(step(kindOf, PART.bulb + 0.5));
  m.positionNode = positionGeometry.add(normal.mul(swell).mul(isBulb));

  m.fragmentNode = Fn(() => {
    const kind = kindOf.toVar();
    const is = (what: number): F => step(what - 0.5, kind).mul(step(kind, what + 0.5));
    const tone = attribute<"vec4">("tone", "vec4");
    const paint = tone.rgb.mul(tone.rgb).toVar();
    // On a sharp bend of a tube the normal can pass through zero.
    const n = normal.div(normal.length().max(0.01)).toVar();
    // At the rim of a shape a pixel reads its cell from beyond the edge: keep what goes into exp() within its range.
    const cell = attribute<"vec4">("cell", "vec4").toVar();
    const slope = cell.fwidth().clamp(1e-4, 1).toVar();
    const away = positionWorld.sub(cameraPosition).toVar();
    const distance = away.length().toVar();
    const ray = away.div(distance).toVar();
    const high = positionWorld.y.sub(STREET_Y).max(0).toVar();
    const facing = abs(dot(ray, n)).clamp(0, 1).toVar();
    const px = pixel(positionWorld).max(1e-5).toVar();
    /** 1 for who flies beside it, 0 for who stands at the rail: there the small parts look like what they stand on. */
    const near = smoothstep(0.024, 0.012, px).toVar();
    const [panel, disc, star, bulb, lamp, frame] = [is(PART.panel), is(PART.disc), is(PART.star), is(PART.bulb), is(PART.lamp), is(PART.frame)];
    const [letter, redTube, whiteTube, starTube] = [is(PART.letter), is(PART.redTube), is(PART.whiteTube), is(PART.starTube)];
    const onDisc = disc.add(letter).add(redTube).add(whiteTube).toVar();
    const plain = is(PART.paint).toVar();
    /** How much of a pixel lies on a band around 0. */
    const share = (at: F, half: number, width: F): F => min(float(half), at.add(width.mul(0.5))).sub(max(float(half).negate(), at.sub(width.mul(0.5)))).div(width).clamp(0, 1);
    /** 1 on a band around 0 that is at least a pixel wide. */
    const line = (at: F, half: number, width: F): F => clamp(max(float(half), width.mul(0.5)).sub(abs(at)).div(width).add(0.5), 0, 1);

    // The letters: as sharp as the screen from near, and the soft mean of the sheet from far.
    const crisp = (raw: F, ramp: F): F => mix(raw, raw.sub(0.5).mul(ramp).add(0.5), step(1, ramp)).clamp(0, 1);
    const place = cell.xy.mul(vec2(SHEET.wide, SHEET.high)).toVar();
    const wide = max(dFdx(place).length(), dFdy(place).length()).max(1e-5).toVar();
    const ramp = float((SOFT * SHEET.wide) / SHEET_PX).div(wide).toVar();
    const raw = texture(sheet, cell.xy).rgb.toVar();
    const p = cell.zw;
    const fromMark = p.sub(vec2(...MAKER.at)).toVar();
    const markPlace = fromMark.clamp(vec2(-0.17, -0.08), vec2(0.17, 0.08)).mul(MARK.times).add(vec2(MARK.x, SHEET.high - MARK.y));
    const markInk = crisp(texture(sheet, markPlace.div(vec2(SHEET.wide, SHEET.high))).r, ramp.div(MARK.times));
    const markMean = share(fromMark.x, MAKER.wide / 2 + 0.008, wide).mul(share(fromMark.y, MAKER.high / 2 + 0.008, wide)).mul(MARK_MEAN);
    const mark = mix(markInk, markMean, smoothstep(0.018, 0.042, wide)).mul(panel).toVar();
    const redInk = max(crisp(raw.r, ramp), mark).toVar();
    // Thin blue strokes lose to the white around them from far away.
    const blueInk = crisp(raw.g, ramp).mul(mix(1.35, 1, near)).min(1).mul(panel).toVar();

    // Weather: a slow stain, a fine one, and streaks that ran down.
    const side = mix(positionWorld.x, positionWorld.z, step(0.7, abs(n.x)));
    // The wall bends, so its weather follows the edge.
    const flat = mix(vec2(side, positionWorld.y), cell.xy, frame).toVar();
    const stain = texture(clouds, flat.mul(0.19)).r.toVar();
    const grain = texture(clouds, flat.mul(1.7)).r.toVar();
    const streak = texture(clouds, flat.mul(vec2(0.9, 0.035))).r.toVar();

    const red = vec3(0.55, 0.012, 0.03);
    const blue = vec3(0.01, 0.12, 0.5);
    const lettered = mix(mix(paint, red, redInk), blue, blueInk).toVar();
    const albedo = mix(paint, lettered, panel.add(onDisc)).toVar();

    // The panel is five sheets with seams between them, over a row of tubes.
    const sheetAt = p.x.add(1.3).div(0.85).add(0.5).clamp(0, 4).toVar();
    const seams = max(share(sheetAt.fract().sub(0.5).mul(0.85), 0.004, wide).mul(step(abs(p.x), 1.7)), share(p.y.add(0.36), 0.003, wide).mul(0.5)).mul(panel).toVar();
    const pane = hash2(vec2(floor(sheetAt), step(-0.36, p.y).add(n.z))).sub(0.5).mul(panel).toVar();
    const tubes = cos(p.x.mul((Math.PI * 2) / 0.283)).mul(smoothstep(0.1, 0.04, wide)).mul(0.055);
    // The discs before it, as a distance from the nearest one: their shadows by day and their light at night.
    const front = step(0, n.z.negate()).mul(panel).toVar();
    const fromDisc = (at: V2): F => {
      const i = floor(at.x.add(2.1).div(0.67).add(0.5)).clamp(0, 6);
      return at.sub(vec2(i.mul(0.67).sub(2.1), sin(i.mul((Math.PI * 0.62) / 6)).mul(0.14).add(0.93))).length().sub(0.335);
    };
    const reach = p.x.div(3.06).pow2().add(p.y.div(1.57).pow2());
    const backlight = float(0.6).sub(reach.mul(0.27)).mul(tubes.add(1)).mul(pane.mul(0.05).add(1)).mul(seams.mul(-0.45).add(1)).toVar();
    const panelLight = mix(mix(vec3(1, 0.95, 0.84), vec3(1, 0.012, 0.028), redInk), vec3(0.012, 0.16, 0.95), blueInk)
      .mul(backlight)
      .add(mix(vec3(0.9, 0.95, 1), vec3(0.3, 0.02, 0.03), max(redInk, blueInk)).mul(fromDisc(p).max(0).div(-0.16).exp()).mul(front).mul(0.22));

    // Discs from far: they glow white with a ring at the rim, and the letters are plain red, because a strong tube
    // would burn them to pink and hide the word.
    const ring = line(cell.z.sub(0.893), 0.035, slope.z);
    const discFar = vec3(1, 0.93, 0.82).mul(ring.mul(0.45).add(0.4)).mul(redInk.mul(0.96).oneMinus()).add(vec3(1, 0.014, 0.02).mul(redInk.mul(0.55)));
    // From near they are old brushed tin in the light of their own neon.
    const brushed = texture(clouds, vec2(place.x.add(place.y), place.y.sub(place.x).mul(0.16)).mul(1.3).add(cell.w.mul(0.37))).r;
    const redAt = (x: number, y: number): F => texture(sheet, cell.xy.add(vec2(x / SHEET.wide, y / SHEET.high))).level(float(4)).r;
    const redAir = redAt(0.05, 0.02).add(redAt(-0.02, 0.05)).add(redAt(-0.05, -0.02)).add(redAt(0.02, -0.05)).mul(0.25).toVar();
    const worn = brushed.sub(0.5).mul(1.1).add(grain.sub(0.5).mul(0.35)).add(0.95).clamp(0.5, 1.2).toVar();
    const rimAir = cell.z.sub(0.893).div(0.17).pow2().negate().exp();
    const faceNear = vec3(1, 0.95, 0.88).mul(rimAir.mul(0.34).add(0.055)).add(vec3(1, 0.02, 0.025).mul(redAir.mul(0.75))).mul(worn);
    const letterNear = vec3(1, 0.012, 0.02).mul(mix(0.2, 0.5, max(n.z.negate(), 0)));
    const core = facing.pow2().toVar();
    const redNeon = mix(vec3(1, 0.02, 0.015).mul(1.25), vec3(1, 0.26, 0.16).mul(2.1), core);
    const whiteNeon = mix(vec3(0.75, 0.8, 0.95), vec3(1.75, 1.72, 1.7), core);
    const discNear = faceNear.mul(disc).add(letterNear.mul(letter)).add(redNeon.mul(redTube)).add(whiteNeon.mul(whiteTube));
    const discLight = mix(discFar, discNear, near);

    const edge = line(cell.x.sub(0.12), 0.055, slope.x).toVar();
    const gold = mix(vec3(1, 0.5, 0.05), vec3(1, 0.05, 0.02), cell.y).toVar();
    const starLight = gold.mul(edge.mul(1.7).mul(near.oneMinus())).add(gold.mul(vec3(1, 0.3, 0.2)).mul(cell.x.max(0).div(-0.2).exp()).mul(near).mul(0.34)).add(vec3(1, 0.06, 0.015).mul(cell.x.mul(0.1).add(0.12)));
    const starNeon = gold.mul(mix(float(1.7), core.mul(1.4).add(1.1), near)).add(vec3(0.5, 0.32, 0.2).mul(core).mul(near));

    // One bulb in four rests, and the rest wanders slowly along the edge.
    const awake = (i: F): F => cos(i.div(CHASE.every).sub(clock.div(CHASE.every * CHASE.step)).mul(Math.PI * 2)).mul(0.5).add(0.5).max(0).pow(3).mul(-1.4).add(1.6);
    const bulbLight = mix(vec3(1, 0.72, 0.36), mix(vec3(1, 0.3, 0.045), vec3(1.25, 0.86, 0.5), core), near).mul(awake(cell.x)).toVar();

    // The wall of the cabinet carries them, each in its own pool of light; the frame has joints and rivets.
    const apart = AROUND / BULBS;
    const along = cell.x.div(apart).toVar();
    const poolOf = (i: F): F => float(1).add(along.sub(i).sub(0.5).mul(apart).pow2().add(cell.y.pow2()).div(0.0055)).pow(-1.5).mul(awake(i));
    const own = floor(along).toVar();
    const pool = poolOf(own.sub(1)).add(poolOf(own)).add(poolOf(own.add(1))).mul(step(cell.z, 0.5));
    const joint = share(cell.x.div(AROUND / 11).fract().sub(0.5).mul(AROUND / 11), 0.004, slope.x.max(px));
    const rivet = smoothstep(0.011, 0.007, vec2(cell.x.div(AROUND / 44).fract().sub(0.5).mul(AROUND / 44), cell.w.sub(0.5).mul(0.105)).length()).mul(step(0.5, cell.z)).mul(step(cell.z, 1.5)).mul(smoothstep(0.02, 0.006, px));
    const inner = step(1.5, cell.z);
    const frameLight = vec3(1, 0.62, 0.24).mul(pool.mul(0.85)).add(vec3(1, 0.95, 0.84).mul(inner).mul(0.3)).mul(frame);

    // The little lamps at its foot reach the legs, the frame from below, and hardly the top.
    const upward = vec3(1, 0.8, 0.52).mul(max(dot(n, vec3(0, -0.62, -0.78)), 0).mul(0.75).add(0.1)).mul(high.div(5.2).negate().exp());

    // What time did to the paint, and what lies in the shade of other parts.
    const ribs = mix(1, cos(cell.x.mul(Math.PI * 2)).mul(0.3).add(0.7), cell.y.mul(plain).mul(smoothstep(0.7, 0.3, slope.x)));
    const dirt = cell.z.clamp(0, 1).mul(plain).mul(stain.mul(0.5).add(0.45));
    const old = mix(1, streak.sub(0.5).mul(0.7).add(grain.sub(0.5).mul(0.22)).add(0.97).clamp(0.6, 1.1), plain.add(frame).mul(near))
      .mul(mix(1, stain.sub(0.5).mul(0.16).add(0.985), panel))
      .mul(dirt.mul(-0.62).add(1))
      .mul(joint.mul(frame).mul(-0.6).add(1))
      .mul(rivet.mul(frame).mul(-0.3).add(1))
      .mul(mix(1, worn, disc.mul(near).mul(0.75)));
    const shade = cell.w.clamp(0, 1).mul(plain).oneMinus().toVar();
    const body = albedo.mul(old).mul(ribs).toVar();
    const rusty = mix(body, vec3(0.16, 0.075, 0.03), dirt.mul(smoothstep(0.5, 0.75, grain)).mul(0.6).mul(near));

    const mirrored = normalize(ray.reflect(n));
    const slant = facing.oneMinus().max(0).pow(5).mul(0.6);
    const glass = bulb.add(redTube).add(whiteTube).add(starTube);
    const mirror = skyLight(levels, mirrored).mul(slant.add(glass.mul(0.07)).add(0.035)).mul(near).mul(shade).toVar();

    const night = rusty
      .mul(streetGlow(high).mul(shade).add(0.022).add(upward.mul(shade)))
      .add(vec3(1, 0.7, 0.36).mul(rusty).mul(plain.add(frame)).mul(smoothstep(4.4, 5.4, high)).mul(max(abs(n.z), 0).mul(0.16).add(0.05)))
      .add(frameLight.mul(rusty))
      .add(panelLight.mul(panel))
      .add(discLight.mul(onDisc))
      .add(starLight.mul(star))
      .add(starNeon.mul(starTube))
      .add(bulbLight.mul(bulb))
      .add(vec3(1, 0.88, 0.66).mul(lamp).mul(3))
      .add(mirror);

    // By day the open sky before it lights its front, and the sun stands behind it.
    const shadow = smoothstep(0.09, -0.05, fromDisc(p.sub(vec2(0.18, -0.19)))).mul(front).mul(0.32).oneMinus();
    const sunny = max(dot(n, vec3(...CITY_SUN)), 0).mul(cloudShade(clouds, positionWorld.xz, clock)).mul(shade);
    const tubeByDay = star.mul(edge).mul(near.oneMinus()).mul(cell.y.oneMinus());
    const glassy = mix(mix(rusty, vec3(0.75, 0.42, 0.03), tubeByDay), vec3(0.78, 0.6, 0.5), redTube.add(whiteTube).mul(near).mul(0.75));
    const day = glassy
      .mul(seams.mul(-0.4).add(1))
      .mul(
        dayGlow(n, shade.mul(0.6).add(0.4))
          .mul(1.15)
          .add(vec3(1.5, 1.32, 1.08).mul(max(dot(n, vec3(0.5, 0.52, -0.69)), 0)).mul(shade))
          .add(SUNLIGHT.mul(sunny).mul(0.8)),
      )
      .mul(shadow)
      .mul(mix(1, 1.15, bulb))
      .add(bulbLight.mul(bulb).mul(near).mul(0.45))
      .add(redNeon.mul(redTube).mul(near).mul(0.5))
      .add(mirror);
    const { haze, fog, glare } = airTo(levels, ray, distance, high, float(0.5));
    return vec4(mix(mix(day, night, levels.night), haze, fog).mul(glare), 1);
  })();
  const mesh = new Mesh(signPlan().geometry, m);
  mesh.name = "Welcome sign";
  return { mesh, sheet };
}

/** Where it stands. Plans that run without a page read it from sign-plan.ts. */
export { SIGN };
