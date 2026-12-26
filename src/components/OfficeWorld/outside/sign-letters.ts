/** The words of the roadside sign as plain lines: the sheet of letters paints them, and the letters of neon are bent along them. */

export type Spot = readonly [number, number];
/** One stroke of the brush. `cut`: its first and its last end are cut level, at the height where they stand. */
export type Stroke = { spots: readonly Spot[]; cut: readonly [boolean, boolean] };

type Letter = { wide: number; lines: string };

/**
 * Letters as strokes in a box one unit high: no font, so every machine draws the same sign. A bar parts the strokes,
 * and one that starts with ~ is a smooth bow through its points, up to a slash. An end above 1 or under 0 is cut
 * level with the strokes that lie there.
 */
const BLOCK: Record<string, Letter> = {
  A: { wide: 0.8, lines: "0,-.06 .37,.98 .43,.98 .8,-.06|.13,.25 .67,.25" },
  C: { wide: 0.68, lines: "~.68,.79 .54,.94 .36,1 .18,.933 .048,.75 0,.5 .048,.25 .18,.067 .36,0 .54,.06 .68,.21" },
  D: { wide: 0.72, lines: ".3,1 0,1 0,0 .3,0|~.18,1 .28,1 .5,.933 .661,.75 .72,.5 .661,.25 .5,.067 .28,0 .18,0" },
  E: { wide: 0.56, lines: ".56,1 0,1 0,0 .56,0|0,.52 .48,.52" },
  F: { wide: 0.54, lines: ".54,1 0,1 0,-.06|0,.5 .47,.5" },
  G: { wide: 0.76, lines: "~.7,.81 .56,.945 .38,1 .19,.933 .051,.75 0,.5 .051,.25 .19,.067 .38,0 .57,.05 .7,.16 .76,.32/.76,.46 .42,.46" },
  I: { wide: 0.02, lines: ".01,-.06 .01,1.06" },
  L: { wide: 0.5, lines: "0,1.06 0,0 .5,0" },
  M: { wide: 0.9, lines: "0,-.06 0,1 .1,1 .43,.3 .47,.3 .8,1 .9,1 .9,-.06" },
  N: { wide: 0.76, lines: "0,-.06 0,1 .08,1 .68,0 .76,0 .76,1.06" },
  O: { wide: 0.84, lines: "~.42,1 .21,.933 .056,.75 0,.5 .056,.25 .21,.067 .42,0 .63,.067 .784,.25 .84,.5 .784,.75 .63,.933 .42,1" },
  R: { wide: 0.7, lines: "0,-.06 0,1 .36,1|~.34,1 .56,.94 .66,.74 .56,.54 .34,.48|.36,.48 0,.48|.36,.48 .7,-.06" },
  S: { wide: 0.62, lines: "~.58,.84 .44,.97 .29,1 .12,.95 .04,.8 .07,.64 .22,.55 .4,.48 .56,.38 .6,.22 .52,.06 .32,0 .14,.03 0,.17" },
  T: { wide: 0.66, lines: "0,1 .66,1|.33,1 .33,-.06" },
  U: { wide: 0.72, lines: "0,1.06 0,.34|~0,.36 .03,.19 .16,.04 .36,0 .56,.04 .69,.19 .72,.36|.72,.34 .72,1.06" },
  V: { wide: 0.8, lines: "0,1.06 .37,.02 .43,.02 .8,1.06" },
  W: { wide: 1.16, lines: "0,1.06 .27,.02 .31,.02 .56,.92 .6,.92 .85,.02 .89,.02 1.16,1.06" },
  Y: { wide: 0.8, lines: "0,1.06 .4,.46 .8,1.06|.4,.5 .4,-.06" },
};
const SCRIPT: Record<string, Letter> = {
  B: { wide: 0.6, lines: "~.29,.93 .24,.62 .15,.25 .06,.02|~.02,.78 .12,.94 .34,1.01 .54,.94 .56,.76 .42,.6 .23,.55|~.23,.55 .46,.53 .56,.36 .48,.12 .28,.0 .07,.03" },
  C: { wide: 0.68, lines: "~.6,.7 .68,.86 .58,1 .4,.96 .19,.74 .07,.42 .08,.14 .22,.01 .42,.04 .62,.2" },
  F: { wide: 0.72, lines: "~.06,.86 .1,.99 .3,1 .56,.97 .82,1.05|~.46,.98 .36,.62 .27,.2 .12,.0 .0,.08|~.14,.5 .34,.55 .58,.56" },
  a: { wide: 0.46, lines: "~.4,.42 .24,.47 .06,.32 .03,.1 .14,.0 .29,.12 .4,.42|~.4,.44 .34,.14 .39,.0 .5,.1" },
  b: { wide: 0.4, lines: "~.17,1 .07,.5 .04,.12 .12,.0 .27,.05 .37,.24 .32,.43 .19,.43 .08,.26" },
  c: { wide: 0.36, lines: "~.31,.33 .3,.45 .17,.45 .05,.28 .05,.08 .15,.0 .28,.05 .4,.17" },
  e: { wide: 0.38, lines: "~.06,.19 .2,.23 .32,.35 .26,.47 .13,.43 .04,.25 .05,.07 .16,.0 .29,.04 .42,.17" },
  k: { wide: 0.5, lines: "~.2,1.02 .14,.62 .07,.28 .03,.0|~.43,.45 .33,.44 .2,.3 .08,.22|~.1,.24 .24,.23 .31,.06 .4,.0 .54,.12" },
  l: { wide: 0.24, lines: "~.2,1 .1,.5 .06,.12 .13,.0 .26,.1" },
  m: { wide: 0.66, lines: "~.02,.36 .1,.46 .11,.32 .05,.0|~.08,.2 .19,.42 .3,.43 .29,.24 .24,.0|~.28,.2 .4,.43 .5,.42 .48,.2 .47,.04 .56,.0 .68,.12" },
  o: { wide: 0.4, lines: "~.22,.46 .07,.35 .03,.14 .12,.0 .26,.04 .36,.2 .34,.4 .22,.46" },
  s: { wide: 0.36, lines: "~.33,.4 .21,.47 .11,.4 .16,.28 .28,.18 .24,.03 .1,.0 .0,.09" },
  u: { wide: 0.46, lines: "~.08,.45 .03,.16 .1,.0 .23,.05 .37,.42|~.38,.45 .32,.13 .38,.0 .49,.1" },
};

/** Letters that lean away from each other stand closer. */
const KERN: Record<string, number> = { LA: -0.14, AS: -0.05, GA: -0.05, VA: -0.24, AD: -0.03, EV: -0.08, DA: -0.06, TO: -0.05, LY: -0.24, CA: -0.05, YE: -0.08 };

export type Word = {
  text: string;
  /** Its middle and its size, metres of the sign. The height is that of a capital between the middles of its strokes. */
  at: Spot;
  wide: number;
  high: number;
  /** Width of the brush, and the free space between two letters. */
  thick: number;
  clear?: number;
  /** Written by hand, with round ends. */
  script?: boolean;
  slant?: number;
};

/** The strokes of a word, in metres. `bend`: straight pieces for each part of a bow. */
export function strokesOf({ text, at: [middle, y], wide, high, thick, clear = 0, script = false, slant = 0 }: Word, bend = 5): Stroke[] {
  const letters = [...text];
  const book = script ? SCRIPT : BLOCK;
  const between = letters.length - 1;
  const near = (i: number): number => (i < between ? (script ? 0.03 : (KERN[letters[i] + letters[i + 1]] ?? 0)) : 0);
  const gap = script ? 0 : thick + clear;
  const unit = (wide - between * gap) / letters.reduce((sum, letter, i) => sum + book[letter].wide + near(i), 0);
  const out: Stroke[] = [];
  let left = middle - wide / 2;
  letters.forEach((letter, n) => {
    for (const line of book[letter].lines.split("|")) {
      const [spots, straight = []] = line
        .replace("~", "")
        .split("/")
        .map((run) =>
          run.split(" ").map((point): Spot => {
            const [px, py] = point.split(",").map(Number);
            return [px, py];
          }),
        );
      const from = left;
      const place = ([px, py]: Spot): Spot => [from + px * unit + (py - 0.5) * high * slant, y + (py - 0.5) * high];
      if (line.startsWith("~")) {
        out.push({ spots: [...bow(spots, bend), ...straight].map(place), cut: [false, false] });
        continue;
      }
      const placed = spots.map(place);
      const level = (end: number, next: number): boolean => {
        const py = spots[end][1];
        if (py >= 0 && py <= 1) return false;
        const [[ax, ay], [bx, by]] = [placed[next], placed[end]];
        const t = (y + (py > 1 ? 1 : -1) * (high + thick) * 0.5 - ay) / (by - ay);
        placed[end] = [ax + (bx - ax) * t, ay + (by - ay) * t];
        return true;
      };
      out.push({ spots: placed, cut: [level(0, 1), level(spots.length - 1, spots.length - 2)] });
    }
    left += (book[letter].wide + near(n)) * unit + gap;
  });
  return out;
}

/** A smooth way through places. */
function bow(spots: readonly Spot[], steps: number): Spot[] {
  const out: Spot[] = [spots[0]];
  for (let i = 1; i < spots.length; i++) {
    const [a, b, c, d] = [spots[Math.max(0, i - 2)], spots[i - 1], spots[i], spots[Math.min(spots.length - 1, i + 1)]];
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      const part = (axis: 0 | 1): number => {
        const [p, q] = [b[axis] + (c[axis] - a[axis]) / 6, c[axis] - (d[axis] - b[axis]) / 6];
        const s = 1 - t;
        return s * s * s * b[axis] + 3 * s * s * t * p + 3 * s * t * t * q + t * t * t * c[axis];
      };
      out.push([part(0), part(1)]);
    }
  }
  return out;
}

/** The painted words. The two sides look the same to whoever stands before them: `at` counts to the reader's right. */
export const FRONT_RED: readonly Word[] = [
  { text: "LAS", at: [-1.37, -0.23], wide: 1.24, high: 0.5, thick: 0.15, clear: 0.05 },
  { text: "VEGAS", at: [0.97, -0.23], wide: 2.34, high: 0.5, thick: 0.15, clear: 0.05 },
];
export const FRONT_BLUE: readonly Word[] = [
  // A little bolder than the real one, so that it reads from the balcony.
  { text: "TO", at: [-1.52, 0.31], wide: 0.44, high: 0.225, thick: 0.066, clear: 0.055 },
  { text: "Fabulous", at: [0.21, 0.365], wide: 2.28, high: 0.46, thick: 0.072, script: true, slant: 0.24 },
  { text: "NEVADA", at: [-0.04, -0.84], wide: 1.62, high: 0.2, thick: 0.068, clear: 0.07 },
];
export const BACK_RED: readonly Word[] = [
  { text: "DRIVE", at: [-0.03, 0.82], wide: 1.62, high: 0.33, thick: 0.1, clear: 0.06 },
  { text: "CAREFULLY", at: [-0.02, 0.16], wide: 4.24, high: 0.46, thick: 0.125, clear: 0.075 },
];
export const BACK_BLUE: readonly Word[] = [
  { text: "Come", at: [-0.96, -0.42], wide: 1.66, high: 0.47, thick: 0.08, script: true, slant: 0.2 },
  { text: "Back", at: [0.88, -0.42], wide: 1.42, high: 0.47, thick: 0.08, script: true, slant: 0.2 },
  { text: "SOON", at: [-0.06, -0.86], wide: 1.42, high: 0.18, thick: 0.078, clear: 0.05, slant: 0.24 },
];

/** The name of the sign's maker near the foot of both sides. The owner of the sign asks that it stays there. */
export const MAKER: Word = { text: "YESCO", at: [-0.01, -1.166], wide: 0.285, high: 0.069, thick: 0.0175, clear: 0.013 };

/** One letter of WELCOME, around the middle of its disc. */
export const discLetter = (letter: string): Word => ({ text: letter, at: [0, 0], wide: Math.min(0.36, BLOCK[letter].wide * 0.42), high: 0.36, thick: 0.09 });
