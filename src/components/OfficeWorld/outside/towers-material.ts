import type { Texture } from "three";
import { MeshBasicNodeMaterial, type Node } from "three/webgpu";
import {
  abs,
  attribute,
  cameraPosition,
  clamp,
  cos,
  dFdx,
  dFdy,
  dot,
  exp,
  float,
  floor,
  Fn,
  fract,
  If,
  int,
  length,
  max,
  min,
  mix,
  mod,
  modelViewProjection,
  positionWorld,
  sin,
  smoothstep,
  step,
  texture,
  uniformArray,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import type { Levels } from "../render/levels";
import { roughDepth } from "../render/depth";
import { moonOn } from "./balcony-light";
import { airTo, cloudCap, cloudShade, dayGlow, ROW_SUN, SUNLIGHT } from "./city-light";
import { FLOOD_MOST, LEDGE_MOST } from "./facade-writer.ts";
import { STREET_Y } from "./layout.ts";
import { covered } from "./rooms";
import { SHADE } from "./row-shade.ts";
import { hazeColor } from "./sky";
import { ballGlowAt } from "./sphere";
import { seenFar } from "./strip-material";
import { MODE, ROWS, SIGNS, styleTable } from "./towers-styles.ts";
import { FLOORS, WINDOWS, windowPicture } from "./towers-windows.ts";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

/** Light of the night sky and the city on a wall that no lamp reaches. */
const NIGHT_AIR = vec3(0.017, 0.0175, 0.026);
const LIT_PALE = vec3(0.74, 0.72, 0.68);

/** Share of a pixel `wide` that the line at distance `d` covers, when it is `half` to each side of its middle. */
const stroke = (d: F, half: number, wide: F): F =>
  clamp(min(d.add(wide.mul(0.5)), float(half)).sub(max(d.sub(wide.mul(0.5)), float(-half))), 0, wide).div(wide);

/** Depth, 0 to 1, that takes a sign four metres to the eye at the row. */
const NEARER = 2.8e-7;
/**
 * Where a corner lands on the screen, nearer in depth alone. Where the depth is only good to a few metres this far
 * away, a sign before its wall would come and go while the camera turns.
 */
const nearerInDepth = (share: F): Node<"vec4"> => {
  const at = modelViewProjection as Node<"vec4">;
  return vec4(at.xy, at.z.sub(at.w.mul(share.mul(NEARER).mul(roughDepth()))), at.w);
};

/** How far one curtain reaches into its window when it is shut. */
const CURTAINS = 0.44;

/** The colours of a lamp in a guest's room, from warm to cool. */
const lampColor = (tint: F): V3 =>
  mix(mix(vec3(1, 0.5, 0.19), vec3(1, 0.73, 0.43), smoothstep(0, 0.62, tint)), vec3(0.62, 0.81, 1), smoothstep(0.72, 0.9, tint));

/** Colours of neon and screens around a wheel, all of the same strength. */
const wheel = (turn: F): V3 => cos(vec3(turn, turn.sub(0.33), turn.sub(0.67)).mul(6.2832)).mul(0.5).add(0.5).max(0).pow(2.3);

/** A slow picture of our own on a screen: `q` runs 0 to 1 up it and as far across as it is wide. */
const screenPicture = (q: V2, id: F, seed: F, clock: F): V3 => {
  const hue = fract(id.mul(0.381).add(seed));
  const [one, two, three] = [wheel(hue), wheel(hue.add(0.28)), mix(wheel(hue.add(0.55)), vec3(1, 0.96, 0.9), 0.45)];
  const kind = mod(id, 4);
  const drift = clock.mul(0.09).add(seed.mul(9));
  const swell = sin(q.x.mul(2.6).add(drift.mul(2))).mul(0.16).add(sin(q.x.mul(5.2).sub(drift.mul(1.6))).mul(0.07));
  const ground = mix(one, two, smoothstep(0.1, 0.95, q.y.add(swell)));
  const waves = mix(ground, three, smoothstep(0.06, 0, abs(fract(q.y.add(swell).mul(2.2)).sub(0.5)).sub(0.12)).mul(0.8));
  const sun = length(q.sub(vec2(sin(drift).mul(0.18).add(0.62), 0.5)));
  const disc = mix(mix(one.mul(0.55), two, q.y), three, smoothstep(0.31, 0.27, sun).add(smoothstep(0.42, 0.4, sun).mul(smoothstep(0.36, 0.38, sun)).mul(0.6)));
  const slant = fract(q.x.add(q.y.mul(0.7)).mul(1.5).sub(drift.mul(0.5)));
  const stripes = mix(one, mix(two, three, step(0.5, q.y).mul(0.35)), smoothstep(0.02, 0.07, slant).mul(smoothstep(0.55, 0.5, slant)));
  const petals = sin(vec2(q.x.sub(0.6), q.y.sub(0.5)).length().mul(17).sub(drift.mul(3))).mul(0.5).add(0.5);
  const rings = mix(two.mul(0.7), mix(one, three, petals), petals);
  return mix(mix(waves, disc, step(0.5, kind)), mix(stripes, rings, step(2.5, kind)), step(1.5, kind));
};

/** Distance to the shape of a sign. `q` is 0 in its middle, 1 at its top, and `wide` at its side. */
function signDistance(q: V2, shape: F, wide: F, clock: F): F {
  const far = float(9);
  const waves = min(min(abs(q.y.sub(0.42).sub(sin(q.x.mul(3.4)).mul(0.2))), abs(q.y.sub(sin(q.x.mul(3.4).add(0.7)).mul(0.2)))), abs(q.y.add(0.42).sub(sin(q.x.mul(3.4).add(1.4)).mul(0.2)))).mul(0.85);
  const turn = 6.2832 / 5;
  const round = q.toVar();
  const angle = round.x.atan(round.y).toVar();
  const point = abs(mod(angle.add(turn / 2), turn).sub(turn / 2));
  // One edge of a point: from its tip at 0.92 to the corner between two points at 0.4.
  const at = vec2(cos(point), sin(point)).mul(length(round));
  const [tip, inner] = [vec2(0.92, 0), vec2(0.4 * Math.cos(turn / 2), 0.4 * Math.sin(turn / 2))];
  const edge = inner.sub(tip);
  const star = length(at.sub(tip).sub(edge.mul(clamp(dot(at.sub(tip), edge).div(dot(edge, edge)), 0, 1))));
  const gap = 0.62;
  const chevron = abs(mod(q.x.add(abs(q.y).mul(0.75)).sub(clock.mul(0.22)), gap).sub(gap / 2)).mul(0.8);
  const arrows = mix(chevron, far, step(0.72, abs(q.y)));
  const low = vec2(q.x, q.y.add(0.8));
  const ray = abs(mod(low.x.atan(low.y).add(0.13), 0.26).sub(0.13)).mul(length(low));
  const fan = mix(far, ray, step(0.45, length(low)).mul(step(length(low), 1.6)).mul(step(abs(low.x), low.y.mul(3.2))));
  const rhomb = abs(q.x).mul(0.75).add(abs(q.y)).toVar();
  const diamond = min(min(abs(rhomb.sub(0.3)), abs(rhomb.sub(0.6))), abs(rhomb.sub(0.9))).mul(0.8);
  const [outer, bite] = [length(q).sub(0.78), length(q.sub(vec2(-0.34, 0.1))).sub(0.62)];
  const moon = abs(max(outer, bite.negate()));
  const stripes = abs(mod(q.y.add(1.03), 0.42).sub(0.21));
  const inside = step(abs(q.x), wide.sub(0.12));
  const pick = (n: number, d: F, rest: F): F => mix(rest, d, step(abs(shape.sub(n)), 0.5));
  const names = { waves: mix(far, waves, inside), star, arrows: mix(far, arrows, inside), fan, diamond, moon, stripes: mix(far, stripes, inside) };
  return SIGNS.reduce<F>((rest, name, n) => pick(n, names[name], rest), far);
}

/** The one material of the hotels, the halls at their feet and the towers behind them. `above` is RowShade's picture. */
export function towersMaterial(levels: Levels, clouds: Texture, above: Texture): { material: MeshBasicNodeMaterial; free: () => void } {
  const weather = weatherOf(levels);
  const { clock } = weather;
  const { night } = levels;
  const { map: windows, means } = windowPicture();
  const table = uniformArray<"vec4">(styleTable(), "vec4");

  const m = new MeshBasicNodeMaterial();
  m.name = "Row facades";
  m.vertexNode = nearerInDepth(attribute<"vec4">("kind", "vec4").z);
  m.fragmentNode = Fn(() => {
    const kind = attribute<"vec4">("kind", "vec4").toVar();
    const first = int(floor(kind.x.mul(255).add(0.5))).mul(ROWS).toVar();
    const row = (k: number): Node<"vec4"> => table.element(first.add(k)).toVar() as unknown as Node<"vec4">;
    const seed = floor(kind.y.mul(255).add(0.5)).div(255).toVar();
    const n = attribute<"vec4">("normal", "vec4").xyz.normalize().toVar();
    const toneOf = attribute<"vec4">("tone", "vec4").toVar();
    const tone = toneOf.rgb.mul(toneOf.rgb).toVar();
    const floodOf = attribute<"vec4">("flood", "vec4").toVar();
    const flood = floodOf.rgb.mul(floodOf.rgb).mul(FLOOD_MOST).toVar();
    const p = attribute<"vec2">("cell", "vec2").toVar();
    const [up, down] = [attribute<"vec2">("lamps", "vec2").x.max(0).toVar(), attribute<"vec2">("lamps", "vec2").y.max(0).toVar()];
    const at = positionWorld.toVar();
    const away = at.sub(cameraPosition).toVar();
    const distance = away.length().toVar();
    const ray = away.div(distance).toVar();
    const high = at.y.sub(STREET_Y).max(0).toVar();
    // All slopes are taken before the shader branches.
    const w = max(abs(dFdx(p)).add(abs(dFdy(p))), 1e-4).toVar();
    const along = at.x.sub(at.z).toVar();
    const stain = texture(clouds, vec2(along.mul(0.017).add(seed.mul(7)), at.y.mul(0.011))).g.toVar();
    const mist = texture(clouds, vec2(at.x.add(at.z).mul(0.0016).add(clock.mul(0.0012)), at.y.mul(0.0052))).r.toVar();

    const look = row(2);
    const mode = look.x;
    const colorNight = vec3(0).toVar();
    const colorDay = vec3(0).toVar();

    // The sun, the clouds' shadows and the shadows of the neighbours.
    const spotOf = (xz: V2): V2 => xz.sub(vec2(SHADE.x0, SHADE.z0)).div(vec2(SHADE.wide * SHADE.cell, SHADE.deep * SHADE.cell));
    const over = texture(above, spotOf(at.xz.add(n.xz.mul(2.6)))).level(float(0)).toVar();
    const inSun = smoothstep(-1.6, 1.6, high.sub(over.r.mul(SHADE.top)))
      .mul(cloudShade(clouds, at.xz, clock))
      .mul(max(dot(n, ROW_SUN), 0))
      .toVar();
    // A wall close behind another one sees less of the sky.
    const crowd = texture(above, spotOf(at.xz.add(n.xz.mul(12)))).level(float(0)).g.mul(SHADE.top);
    const open = smoothstep(-26, 8, high.sub(crowd)).mul(0.62).add(0.38).mul(smoothstep(-6, 16, high).mul(0.4).add(0.6)).toVar();
    const dayAir = dayGlow(n, open).add(vec3(0.15, 0.125, 0.1).mul(open)).toVar();
    const nightAir = NIGHT_AIR.add(moonOn(levels, n).mul(0.22))
      .add(vec3(0.26, 0.31, 0.45).mul(weather.flash).mul(max(dot(n, vec3(weather.flashAt)), 0).add(0.1)).mul(0.3))
      .add(ballGlowAt(levels, at, n))
      .toVar();
    const isNight = night.greaterThan(0.001);
    const isDay = night.lessThan(0.999);

    If(mode.lessThan(MODE.neon - 0.5), () => {
      const [pane, glassOf, piers, lines, lineGlow, fin, reachOf] = [row(0), row(1), row(3), row(4), row(5), row(6), row(7)];
      const [tint, gloss] = [glassOf.rgb, glassOf.a];
      const f = fract(p).toVar();
      const isRunning = step(MODE.running - 0.5, mode).toVar();
      const isLamps = step(MODE.lamps - 0.5, mode).mul(isRunning.oneMinus()).toVar();
      const isHall = step(MODE.halls - 0.5, mode).mul(step(mode, MODE.halls + 0.5)).toVar();
      const guests = step(mode, MODE.rooms + 0.5).toVar();

      const inX = clamp(f.x.sub(pane.x).div(max(pane.y.sub(pane.x), 0.01)), 0, 1).toVar();
      const bend = inX.mul(2).sub(1);
      const top = pane.w.sub(look.w.mul(pane.w.sub(pane.z)).mul(bend.mul(bend))).toVar();
      const across = covered(p.x, pane.x, pane.y, w.x).clamp(0, 1).toVar();
      const upward = covered(p.y, pane.z, top, w.y).clamp(0, 1).toVar();
      const groups = p.x.div(piers.x).toVar();
      const wideGroups = w.x.div(piers.x).toVar();
      const half = piers.y.mul(0.5).div(piers.x).toVar();
      const pier = covered(groups.add(half), float(0), half.mul(2), wideGroups).clamp(0, 1).toVar();
      const glass = across.mul(upward).mul(pier.oneMinus()).toVar();
      /** 1 where a window is large enough on the screen to look into it. */
      const near = smoothstep(0.17, 0.05, max(w.x, w.y)).toVar();
      const far = smoothstep(0.7, 1.25, max(w.x, w.y)).toVar();

      // The windows that a pixel touches, each by its share of it: two across, two up.
      const [lowX, lowY] = [p.x.sub(w.x.mul(0.5)).toVar(), p.y.sub(w.y.mul(0.5)).toVar()];
      const shareOf = (cell: F, low: F, wide: F, from: F, to: F): F =>
        clamp(min(low.add(wide), cell.add(to)).sub(max(low, cell.add(from))), 0, wide).div(wide);
      const shift = floor(vec2(seed.mul(113), seed.mul(59)));
      const roomAt = (cell: V2): Node<"vec4"> => texture(windows, cell.add(shift).add(0.5).div(vec2(WINDOWS, FLOORS))).level(float(0));
      const [cx, cy] = [floor(lowX).toVar(), floor(lowY).toVar()];
      const rooms = vec3(0).toVar();
      const shut = float(0).toVar();
      const cool = look.z;
      const lampOf = (room: Node<"vec4">, cell: V2): V3 => {
        const guest = lampColor(mix(room.b, 0.95, cool)).mul(mix(room.r, room.g, isHall));
        // Lamps one after the other, one wave in about three seconds.
        const run = sin(cell.x.sub(cell.y.mul(1.7)).mul(6.2832 / 9).sub(clock.mul(2))).mul(0.42).add(0.58);
        return mix(mix(guest, vec3(0.86, 0.93, 1).mul(room.g.mul(0.4).add(0.6)), isLamps), flood.mul(run), isRunning);
      };
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
        const cell = vec2(cx.add(i), cy.add(j)).toVar();
        const room = roomAt(cell).toVar();
        const tall = shareOf(cell.y, lowY, w.y, pane.z, top).toVar();
        const part = shareOf(cell.x, lowX, w.x, pane.x, pane.y).mul(tall).toVar();
        // Curtains leave a gap of its own width in each window, and light comes through them dimmer.
        const drawn = room.a.mul(CURTAINS).mul(guests).mul(pane.y.sub(pane.x)).toVar();
        const gap = shareOf(cell.x, lowX, w.x, pane.x.add(drawn), pane.y.sub(drawn)).mul(tall).toVar();
        rooms.addAssign(lampOf(room, cell).mul(mix(part, gap, 0.72)));
        shut.addAssign(part.sub(gap));
      }
      const meanRoom = lampColor(mix(float(means.tint), 0.95, cool)).mul(mix(means.rooms * (1 - 0.72 * 2 * CURTAINS * means.shut), means.halls, isHall));
      const mean = mix(mix(meanRoom, vec3(0.8, 0.86, 0.93), isLamps), flood.mul(0.58), isRunning);
      rooms.assign(mix(rooms.mul(pier.oneMinus()), mean.mul(glass), far));
      shut.assign(mix(shut.mul(pier.oneMinus()), glass.mul(means.shut * 2 * CURTAINS).mul(guests), far));

      // From close by a window has a frame in its middle and a ceiling that is brighter than its floor.
      const own = roomAt(floor(p)).toVar();
      const inY = clamp(f.y.sub(pane.z).div(max(top.sub(pane.z), 0.01)), 0, 1).toVar();
      const post = stroke(abs(inX.sub(0.5)), 0.028, w.x.mul(1.6)).mul(near).mul(step(MODE.lamps - 0.5, mode).oneMinus()).toVar();
      const ceiling = mix(1, inY.mul(0.75).add(0.62), near.mul(isRunning.oneMinus()));
      rooms.mulAssign(ceiling.mul(post.oneMinus()));

      const besidePier = covered(groups.sub(half), float(0), half.mul(1.1), wideGroups).clamp(0, 1).toVar();
      const finHalf = fin.w.mul(0.5).div(piers.x);
      const finLine = covered(groups.add(finHalf), float(0), finHalf.mul(2), wideGroups).clamp(0, 1).toVar();
      const storeys = p.y.div(lines.x).toVar();
      const thick = lines.y.div(lines.x).toVar();
      const line = covered(storeys.add(thick.mul(0.5)), float(0), thick, w.y.div(lines.x)).clamp(0, 1).toVar();
      // Runs of light along the edge of a floor: each has a length of its own, or none.
      const runX = lowX.div(3).toVar();
      const runWide = w.x.div(3).toVar();
      const runCell = floor(runX).toVar();
      const level = floor(p.y.add(0.5)).toVar();
      const isLit = (cell: F): F => step(0.8, roomAt(vec2(cell.mul(3).add(17), level.add(40))).g);
      const dashes = isLit(runCell).mul(shareOf(runCell, runX, runWide, float(0), float(1))).add(isLit(runCell.add(1)).mul(shareOf(runCell.add(1), runX, runWide, float(0), float(1))));
      const burns = mix(1, mix(dashes, 0.4, smoothstep(0.7, 1.2, runWide)), lines.z).toVar();

      const wallPart = glass.oneMinus().toVar();
      const dirt = stain.mul(0.26).add(0.86);
      const strip = across.mul(upward.oneMinus()).mul(pier.oneMinus()).mul(piers.w).toVar();
      const wall = mix(tone.mul(pier.mul(piers.z).mul(1.6).add(1)).mul(dirt), tint.mul(0.3), strip.div(max(wallPart, 0.001)).clamp(0, 1)).toVar();
      const bounce = ray.reflect(n).toVar();
      const slant = float(1).sub(abs(dot(ray, n))).max(0).pow(4).toVar();
      const shiny = mix(gloss, 1, slant).toVar();

      If(isNight, () => {
        // Lamps stand at the foot of the wall between its piers, and a second row hangs under the eaves.
        const pools = cos(groups.mul(6.2832)).mul(-0.36).mul(exp(up.mul(-0.16))).mul(smoothstep(0.5, 0.2, wideGroups)).mul(step(0.01, piers.y)).add(1);
        const reach = exp(up.mul(reachOf.x).negate()).mul(pools).add(exp(down.mul(-0.24)).mul(lineGlow.a)).add(reachOf.y).toVar();
        const lamps = flood.mul(reach).mul(isRunning.oneMinus()).toVar();
        const lit = wall.mul(nightAir.add(lamps));
        const dark = hazeColor(levels, bounce).mul(shiny).mul(mix(vec3(1), tint.mul(2.2).add(0.1), 0.7)).mul(0.55);
        const pane_ = dark.add(lamps.mul(tint).mul(0.2)).mul(glass).add(rooms.mul(look.y));
        colorNight.assign(lit.mul(wallPart).add(pane_));
        colorNight.assign(mix(colorNight, lineGlow.rgb.mul(burns).mul(stain.mul(0.35).add(0.82)).add(tone.mul(nightAir)), line));
        colorNight.assign(mix(colorNight, fin.rgb.mul(exp(up.mul(-0.012)).mul(0.5).add(0.62)), finLine));
      });
      If(isDay, () => {
        const under = floodOf.a.mul(LEDGE_MOST).toVar();
        const shaded = smoothstep(under.mul(1.7), under.mul(1.1), down).mul(step(0.05, under)).toVar();
        const sun = SUNLIGHT.mul(inSun).mul(shaded.mul(0.8).oneMinus()).toVar();
        const air = dayAir.mul(shaded.mul(0.35).oneMinus()).toVar();
        const lit = wall.mul(sun.mul(besidePier.mul(0.6).oneMinus()).add(air));
        const ledge = covered(p.y, pane.z.sub(0.09), pane.z, w.y).mul(across).clamp(0, 1).mul(near);
        // The sky that a pane shows, bent a little from pane to pane when one can see single ones.
        const tilt = bounce.y.add(own.b.sub(0.35).mul(0.022).mul(near)).toVar();
        const heaps = smoothstep(0.42, 0.72, texture(clouds, vec2(bounce.x.mul(0.9).add(seed.mul(3)).add(clock.mul(0.0011)), tilt.mul(1.9).add(at.x.mul(0.0007)))).level(float(1)).r).mul(smoothstep(0.005, 0.05, tilt));
        const sky = mix(mix(vec3(0.6, 0.72, 0.88), vec3(0.13, 0.3, 0.68), smoothstep(-0.02, 0.16, tilt)), vec3(1.15, 1.1, 1.04), heaps.mul(0.75));
        const land = vec3(0.27, 0.225, 0.185);
        const seen = mix(land, sky, smoothstep(-0.07, 0.05, tilt)).toVar();
        for (const step_ of [14, 34]) {
          const there = texture(above, spotOf(at.xz.add(bounce.xz.mul(step_)))).level(float(0)).g.mul(SHADE.top);
          seen.assign(mix(seen, vec3(0.3, 0.27, 0.25), smoothstep(-3, 3, there.sub(high.add(tilt.mul(step_)))).mul(0.75)));
        }
        const colored = mix(seen, seen.mul(tint.mul(2.2)).add(tint.mul(sun.mul(0.24).add(air.mul(0.3)))), 0.94);
        const inside = mix(tint.mul(0.1).add(0.012), vec3(0.5, 0.47, 0.42).mul(sun.mul(0.3).add(air)), shut.div(max(glass, 0.001)).clamp(0, 1).mul(gloss.oneMinus()).mul(0.6));
        const recess = mix(1, smoothstep(1, 0.8, inY).mul(0.55).add(0.45), near);
        const paneDay = mix(inside, colored, shiny).mul(recess).mul(post.mul(0.5).oneMinus()).mul(shaded.mul(0.3).oneMinus());
        colorDay.assign(lit.mul(ledge.mul(0.35).add(1)).mul(wallPart).add(paneDay.mul(glass)));
        // Bulbs that are off are pale glass, and decks for cars are dark inside.
        const off = mix(vec3(0.03).mul(air).add(rooms.mul(0.02)), LIT_PALE.mul(sun.add(air)).mul(0.7), isRunning);
        colorDay.assign(mix(colorDay, lit.mul(wallPart).add(off.mul(glass)), max(isRunning, isLamps)));
        colorDay.assign(mix(colorDay, mix(tone, LIT_PALE, lines.w).mul(sun.mul(1.1).add(air)), line.mul(step(0.01, lines.w))));
      });
    })
      .ElseIf(mode.lessThan(MODE.neon + 0.5), () => {
        // A tube of light in the middle of its dark board, with its glow on the board.
        const off = abs(p.y.sub(0.5)).toVar();
        const tube = stroke(off, 0.13, w.y);
        const slow = sin(p.x.mul(0.16).sub(clock.mul(0.7)).add(seed.mul(20))).mul(0.14).add(0.9);
        colorNight.assign(flood.mul(tube.add(exp(off.mul(-7)).mul(0.2))).mul(slow).add(tone.mul(nightAir)));
        const air = SUNLIGHT.mul(inSun).add(dayAir);
        colorDay.assign(mix(tone, mix(vec3(0.62), flood.div(max(max(flood.r, flood.g), max(flood.b, 0.01))), 0.55), tube).mul(air));
      })
      .ElseIf(mode.lessThan(MODE.screen + 0.5), () => {
        // One picture for about fourteen seconds, then the next one comes through it.
        const turn = clock.div(14).add(seed.mul(17)).toVar();
        const now = floor(turn).toVar();
        const next = smoothstep(0.82, 1, fract(turn));
        const picture = mix(screenPicture(p, now, seed, clock), screenPicture(p, now.add(1), seed, clock), next).toVar();
        const tiles = smoothstep(0.02, 0.0, w.y).mul(0.1).mul(step(0.92, fract(p.y.mul(24)))).oneMinus();
        colorNight.assign(picture.mul(flood).mul(tiles));
        colorDay.assign(picture.mul(0.42).add(vec3(0.045).mul(SUNLIGHT.mul(inSun).add(dayAir))));
      })
      .ElseIf(mode.lessThan(MODE.sign + 0.5), () => {
        // `lamps` holds half the width of a sign against half its height.
        const wide = attribute<"vec2">("lamps", "vec2").x;
        const d = signDistance(p, floor(seed.mul(SIGNS.length)), wide, clock).toVar();
        const frame = min(wide.sub(0.05).sub(abs(p.x)), float(0.95).sub(abs(p.y))).abs();
        const px = max(w.x, w.y).toVar();
        const tube = stroke(d, 0.055, px).toVar();
        const rim = stroke(frame, 0.035, px).toVar();
        const second = mix(flood.gbr, flood, 0.35);
        colorNight.assign(flood.mul(tube.add(exp(d.mul(-6)).mul(0.13))).add(second.mul(rim).mul(0.8)).add(tone.mul(nightAir)));
        const air = SUNLIGHT.mul(inSun).add(dayAir);
        const paint = flood.div(max(max(flood.r, flood.g), max(flood.b, 0.01)));
        colorDay.assign(mix(tone, paint.mul(0.7).add(0.1), max(tube, rim.mul(0.6))).mul(air));
      })
      .Else(() => {
        // Paved ground before a door: lamps stand on it every nine metres.
        const off = length(mod(p.add(4.5), 9).sub(4.5)).toVar();
        const pool = exp(off.mul(off).mul(-0.13)).mul(smoothstep(3.5, 1.2, max(w.x, w.y))).add(smoothstep(1.2, 3.5, max(w.x, w.y)).mul(0.3));
        const joints = covered(p.x.div(3), float(0.03), float(1), w.x.div(3)).mul(covered(p.y.div(3), float(0.03), float(1), w.y.div(3))).clamp(0, 1);
        const stone = tone.mul(stain.mul(0.4).add(0.76)).mul(joints.mul(0.2).add(0.8)).toVar();
        const wet = weather.wet.mul(0.5);
        colorNight.assign(stone.mul(nightAir.mul(1.6).add(flood.mul(pool.add(0.12)))).mul(wet.mul(0.4).oneMinus()).add(flood.mul(pool).mul(wet).mul(0.05)));
        colorDay.assign(stone.mul(SUNLIGHT.mul(inSun).add(dayAir)));
      });

    const { haze, fog, glare } = airTo(levels, ray, distance, high, mist);
    const color = mix(mix(colorDay, colorNight, night), haze.mul(1.12), cloudCap(levels, high, mist));
    const veil = mix(fog, 1, toneOf.a.mul(mix(0.62, 0.72, night)));
    return vec4(mix(color, haze, veil).mul(glare), 1);
  })();
  return { material: m, free: () => windows.dispose() };
}

/** Where the lamps stand that light roofs, spires and statues: low, before them and to one side. */
const LAMPS = vec3(0.62, -0.28, -0.73);

/** What the ShapeWriter writes for the hotels: as `shapeMaterial`, but the light of lamps goes round its form. A bulb or a neon line stays even. */
export function towerShapeMaterial(levels: Levels, clouds: Texture): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial();
  m.name = "Tower shapes";
  m.vertexNode = nearerInDepth(float(0.7));
  m.fragmentNode = Fn(() => {
    const tone = attribute<"vec4">("tone", "vec4").toVar();
    const glow = attribute<"vec4">("glow", "vec4").toVar();
    const n = attribute<"vec4">("normal", "vec4").xyz.normalize().toVar();
    const form = smoothstep(-0.75, 1, dot(n, LAMPS)).mul(1.05).add(0.32).toVar();
    const bare = smoothstep(0.95, 1.3, max(glow.r, max(glow.g, glow.b)));
    const blink = smoothstep(0.35, 0.9, sin(weatherOf(levels).clock.mul(2.4))).mul(0.95).add(0.05);
    const own = glow.rgb.mul(mix(form, 1, bare)).mul(mix(1, blink, glow.w));
    const albedo = tone.rgb.mul(tone.rgb).toVar();
    const ball = albedo.mul(ballGlowAt(levels, positionWorld, n));
    return vec4(seenFar(levels, clouds, { n, albedo, wash: tone.a.mul(form), glow: own.add(ball) }), 1);
  })();
  return m;
}
