import { Color } from "three";
import { fromAir, onSite, type Plot } from "./quarter-lots.ts";
import { ink, PATTERN, SURFACE, type Drawing, type Ink } from "./quarter-writer.ts";
import { ARM, STREET_LAMPS } from "./street-lamps.ts";
import { AHEAD, GRID, LAMP, LAST_STREET, SIGNAL, signalPosts, STREET_Y, turned, type Heading } from "./traffic-roads.ts";

/** What stands along the kerbs: poles with the traffic lights, street lamps, stop signs, hydrants and power boxes. */

const plain = (hex: string, code: number = PATTERN.smooth): Ink => ink(SURFACE.plain, new Color(hex), { code });
const STEEL = plain("#8a8d8c");
const DARK_STEEL = plain("#5f6466");
const BLACK = plain("#1b1c1b");
const RED = ink(SURFACE.plain, new Color("#a81f1d"), { lift: 60 });
const WHITE = plain("#e6e4dd");
const GREEN_SIGN = plain("#1f6a45");
const POWER = plain("#6f8468");
const HYDRANT = plain("#d1a12c");
const BASE = plain("#b9b0a3");
/** The glass of a lamp head: brighter than the lanterns of the houses. */
const WARM = ink(SURFACE.lamp, new Color(1, 0.6, 0.26), { extra: 1 });
const COOL = ink(SURFACE.lamp, new Color(1, 0.85, 0.68), { extra: 1 });

type Span = readonly [number, number];

/** A box by its middle on the ground: `along` and `across` are its half sizes along a heading and to its right. `hangs` gives it a floor. */
function boxAt(out: Drawing, x: number, z: number, heading: Heading, along: Span, across: Span, y: Span, paint: Ink, hangs = false): void {
  const [ax, az] = AHEAD[heading];
  const [rx, rz] = AHEAD[turned(heading, 1)];
  const xs = [x + ax * along[0] + rx * across[0], x + ax * along[1] + rx * across[1]].sort((a, b) => a - b);
  const zs = [z + az * along[0] + rz * across[0], z + az * along[1] + rz * across[1]].sort((a, b) => a - b);
  out.box(xs[0], xs[1], STREET_Y + y[0], STREET_Y + y[1], zs[0], zs[1], paint, paint);
  if (!hangs) return;
  const low = STREET_Y + y[0];
  out.face([xs[0], low, zs[0], xs[1], low, zs[0], xs[1], low, zs[1], xs[0], low, zs[1]], [0, -1, 0], paint, [0, 0, 1, 0, 1, 1, 0, 1]);
}

/** The one side of a plate that a driver on this heading reads. A lifted box would shine through from behind. */
function plateAt(out: Drawing, x: number, z: number, heading: Heading, along: number, [r0, r1]: Span, [y0, y1]: Span, paint: Ink): void {
  const [ax, az] = AHEAD[heading];
  const [rx, rz] = AHEAD[turned(heading, 1)];
  const corners = [[r0, y0], [r1, y0], [r1, y1], [r0, y1]].flatMap(([r, y]) => [x + ax * along + rx * r, STREET_Y + y, z + az * along + rz * r]);
  out.face(corners, [-ax, 0, -az], paint, [r0, y0, r1, y0, r1, y1, r0, y1]);
}

function signals(out: Drawing): void {
  const { arm, lamps } = SIGNAL;
  for (const { x, z, heading, heads } of signalPosts()) {
    out.drum(x, z, STREET_Y, STREET_Y + arm + 0.35, 0.15, 0.1, 6, STEEL);
    boxAt(out, x, z, heading, [-0.24, 0.24], [-0.24, 0.24], [0, 0.22], BASE);
    const reach = Math.max(...heads.map((head) => Math.abs(head.x - x) + Math.abs(head.z - z)));
    boxAt(out, x, z, heading, [-0.07, 0.07], [-reach - 0.3, 0], [arm, arm + 0.14], STEEL, true);
    // The lamps hang on the side of the cars that they are for.
    for (const head of heads) boxAt(out, head.x, head.z, heading, [-0.16, 0.1], [-0.27, 0.27], [lamps[2] - 0.28, arm + 0.02], BLACK, true);
    boxAt(out, x, z, heading, [-0.09, -0.05], [-2.3, -0.7], [arm - 0.42, arm - 0.05], GREEN_SIGN);
  }
}

function lamps(out: Drawing): void {
  const { high } = LAMP;
  for (const { x, z, heading, cool } of STREET_LAMPS) {
    const far = fromAir(x, x, z, z);
    if (far < 60) {
      out.drum(x, z, STREET_Y, STREET_Y + 0.35, 0.2, 0.17, 8, BASE);
      out.drum(x, z, STREET_Y + 0.35, STREET_Y + high - 0.45, 0.11, 0.065, 8, STEEL);
      // The arm bends up and over in three pieces.
      const bend: Span[] = [[0, high - 0.5], [0.35, high - 0.12], [1.05, high + 0.04], [ARM - 0.3, high + 0.06]];
      for (let i = 1; i < bend.length; i++) {
        const [[a0, y0], [a1, y1]] = [bend[i - 1], bend[i]];
        boxAt(out, x, z, heading, [a0 - 0.04, a1], [-0.045, 0.045], [Math.min(y0, y1) - 0.045, Math.max(y0, y1) + (i === 1 ? 0 : 0.045)], STEEL);
      }
    } else {
      const thick = far < 200 ? 0.09 : 0.13;
      boxAt(out, x, z, heading, [-thick, thick], [-thick, thick], [0, high], STEEL);
      boxAt(out, x, z, heading, [0, ARM], [-0.05, 0.05], [high - 0.05, high + 0.06], STEEL);
    }
    boxAt(out, x, z, heading, [ARM - 0.42, ARM + 0.42], [-0.17, 0.17], [high - 0.03, high + 0.11], DARK_STEEL, far < 60);
    boxAt(out, x, z, heading, [ARM - 0.32, ARM + 0.32], [-0.13, 0.13], [high - 0.12, high - 0.03], cool ? COOL : WARM, far < 200);
  }
}

/** Red plates where the quiet streets meet the wide ones, on the right of whoever comes. */
function stopSigns(out: Drawing): void {
  for (const i of [-1, 1])
    for (let j = 0; j < LAST_STREET; j++)
      for (const heading of [0, 2] as const) {
        const [ax] = AHEAD[heading];
        const [, rz] = AHEAD[turned(heading, 1)];
        const x = GRID.x + i * GRID.dx - ax * (GRID.avenue + 1.9);
        const z = GRID.z + j * GRID.dz + rz * (GRID.street + 0.5);
        boxAt(out, x, z, heading, [-0.035, 0.035], [-0.035, 0.035], [0, 2.2], STEEL);
        // Eight corners by three boxes, with a white rim.
        for (const [w, h] of [[0.42, 0.18], [0.31, 0.31], [0.18, 0.42]]) {
          plateAt(out, x, z, heading, -0.07, [-w, w], [2.55 - h, 2.55 + h], RED);
          boxAt(out, x, z, heading, [-0.06, -0.04], [-w - 0.04, w + 0.04], [2.55 - h - 0.04, 2.55 + h + 0.04], WHITE);
        }
      }
}

/** Power boxes and hydrants behind the walks. None before our own house, and none on the ground of the motel and the court. */
function boxes(out: Drawing, plot: Plot): void {
  for (let j = 0; j < 3; j++) {
    const z = GRID.z + j * GRID.dz;
    for (const [x, side, kind] of [[34, 1, 0], [-34, -1, 0], [70, -1, 1], [16, 1, 1], [-66, 1, 1], [-92, 1, 0], [96, -1, 0], [-22.5, -1, 1]] as const) {
      const at = z + side * (GRID.street + GRID.walk + 0.55);
      if (onSite(x, at)) continue;
      if (j === 0 && side === -1 && x > plot.x0 - 1 && x < plot.x1 + 1) continue;
      if (kind === 0) {
        out.box(x - 0.62, x + 0.62, STREET_Y + 0.02, STREET_Y + 0.12, at - 0.5, at + 0.5, BASE);
        out.box(x - 0.5, x + 0.5, STREET_Y + 0.12, STREET_Y + 0.98, at - 0.38, at + 0.38, POWER);
      } else {
        out.drum(x, at, STREET_Y, STREET_Y + 0.62, 0.13, 0.12, 7, HYDRANT);
        out.drum(x, at, STREET_Y + 0.62, STREET_Y + 0.82, 0.16, 0.03, 7, HYDRANT);
        out.box(x - 0.24, x + 0.24, STREET_Y + 0.38, STREET_Y + 0.52, at - 0.07, at + 0.07, HYDRANT);
      }
    }
  }
}

/** Everything along the roads. */
export function furnish(out: Drawing, plot: Plot): void {
  signals(out);
  lamps(out);
  stopSigns(out);
  boxes(out, plot);
}
