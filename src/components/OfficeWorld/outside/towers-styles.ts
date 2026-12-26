import { Color, Vector4 } from "three";

/**
 * The kinds of wall in the row, as numbers. A face carries only the number of its style, and the one material of the
 * towers reads the rest from this table. Lengths are drawn metres; shares are parts of one window cell.
 */

/** What fills the openings of a wall, and from `neon` on what the whole face is. */
export const MODE = { rooms: 0, halls: 1, lamps: 2, running: 3, neon: 4, screen: 5, sign: 6, ground: 7 } as const;

export type Style = {
  mode?: keyof typeof MODE;
  /** From one window to the next, and from floor to floor. Real floors at half size would be thinner than two pixels. */
  bay: number;
  floor: number;
  /** The pane in its cell: left, right, bottom, top. */
  pane?: readonly [number, number, number, number];
  /** How far the top of a pane bends down at its sides. */
  arch?: number;
  glass?: string;
  /** How much of a mirror the glass is. */
  gloss?: number;
  /** Light of the rooms at night. */
  power?: number;
  /** 0 keeps the rooms' own colours, 1 turns them all to a cool white. */
  cool?: number;
  /** Upright piers: one every so many bays, this many bays wide, and how much paler than the wall. */
  piers?: readonly [every: number, wide: number, lift: number];
  /** 1 fills the wall between two floors with dark glass, so that the windows run into upright strips. */
  strips?: number;
  /** Level lines: one every so many floors, this many floors thick, and how much of it breaks into dashes. */
  lines?: readonly [every: number, thick: number, dashes: number];
  /** Light of the level lines, and how pale they are by day. */
  lineGlow?: readonly [hex: string, power: number];
  linePale?: number;
  /** A line of light on each pier, this many bays wide. */
  fin?: readonly [wide: number, hex: string, power: number];
  /** Share of the light that lamps under the eaves add to those at the foot. */
  eaves?: number;
  /** How fast the light of the foot lamps falls off, per metre, and the share of it that reaches the whole wall. */
  fall?: number;
  rest?: number;
};

export const STYLES = {
  plain: { bay: 4, floor: 4, eaves: 0.5 },
  /** A roof, and everything that stands on one. */
  roof: { bay: 4, floor: 4 },
  punched: { bay: 2.2, floor: 2.2, pane: [0.27, 0.73, 0.24, 0.72], power: 0.8, piers: [4, 0.36, 0.1], eaves: 0.7 },
  /** A smooth gold mirror with pale fins, that are thin orange lines at night. */
  gold: { bay: 2.3, floor: 2.1, pane: [0.03, 0.97, 0.06, 0.95], glass: "#e39a1c", gloss: 0.74, power: 0.32, piers: [2, 0.17, 0.5], fin: [0.17, "#ff5a18", 1.5], eaves: 0.2 },
  /** Tight rows of small dark windows in white. */
  castle: { bay: 1.7, floor: 2.1, pane: [0.3, 0.7, 0.24, 0.74], power: 0.42, piers: [6, 0.3, 0.05], eaves: 0.35 },
  /** Tall windows in pairs between wide piers. The lamps on each ledge light only the first metres over it. */
  pairs: { bay: 2.75, floor: 3.1, pane: [0.07, 0.93, 0.15, 0.87], glass: "#5b6268", gloss: 0.3, power: 0.75, piers: [2, 0.84, 0.08], eaves: 0.25, fall: 0.42, rest: 0.065 },
  /** Tall round-headed windows, lit between the lamps. */
  arches: { bay: 2.75, floor: 8, pane: [0.12, 0.88, 0.05, 0.93], arch: 0.17, glass: "#4d565e", gloss: 0.3, power: 0.8, piers: [2, 0.62, 0.1], eaves: 0.8, fall: 0.14, rest: 0.16 },
  /** Doors and arcades at the foot of a palace, lit from inside. */
  arcade: { mode: "halls", bay: 3.4, floor: 6, pane: [0.2, 0.8, 0, 0.82], arch: 0.4, glass: "#7a6a52", gloss: 0.25, power: 0.95, eaves: 0.9 },
  /** Blue strips of glass between pale piers. */
  strips: { bay: 1.7, floor: 2.3, pane: [0.18, 0.82, 0.1, 0.88], glass: "#43597c", gloss: 0.4, power: 0.75, piers: [3, 0.92, 0.12], strips: 0.9, eaves: 0.9 },
  /** Slim towers of an old skyline: narrow strips, many piers. */
  pilasters: { bay: 1.35, floor: 1.9, pane: [0.24, 0.76, 0.16, 0.8], glass: "#3e4650", gloss: 0.25, power: 0.62, piers: [2, 0.5, 0.16], strips: 0.75, eaves: 0.6 },
  grid: { bay: 1.8, floor: 1.9, pane: [0.16, 0.84, 0.2, 0.86], glass: "#3a4654", gloss: 0.4, power: 0.62, eaves: 0.5 },
  /** Ribbon windows between bands of wall. */
  ribbons: { bay: 2.4, floor: 2.2, pane: [0.02, 0.98, 0.34, 0.88], glass: "#4a5560", gloss: 0.45, power: 0.55, eaves: 0.5 },
  /** White bands of wall with bronze glass between them. The light of its lamps reaches far up. */
  bronzeRibbons: { bay: 2.4, floor: 2.3, pane: [0.02, 0.98, 0.4, 0.92], glass: "#8f5f2c", gloss: 0.6, power: 0.5, eaves: 0.4, fall: 0.03, rest: 0.2 },
  /** Curved glass with thin pale blades before each floor. */
  curtain: { bay: 2.5, floor: 2.1, pane: [0.03, 0.97, 0.08, 0.94], glass: "#8ea3b4", gloss: 0.72, power: 0.9, cool: 0.35, lines: [1, 0.16, 0], linePale: 0.6, eaves: 0.4 },
  /** Black glass whose floors end in thin blades with short runs of blue light. */
  blades: { bay: 2.4, floor: 2.05, pane: [0.03, 0.97, 0.1, 0.94], glass: "#4c5563", gloss: 0.62, power: 0.5, lines: [1, 0.15, 1], lineGlow: ["#a9ccff", 1.15], linePale: 0.42, eaves: 0.2 },
  /** Bronze glass with one thin cream line every two floors. */
  bronze: { bay: 2.6, floor: 2.1, pane: [0.02, 0.98, 0.05, 0.96], glass: "#a4521f", gloss: 0.6, power: 0.42, lines: [2, 0.2, 0], lineGlow: ["#ffab58", 0.95], linePale: 0.85, eaves: 0.3 },
  /** Sea green glass, and floors that burn emerald. */
  emerald: { bay: 2.6, floor: 1.95, pane: [0.02, 0.98, 0.34, 0.98], glass: "#0c8068", gloss: 0.5, power: 0.42, lines: [1, 0.3, 0], lineGlow: ["#10e070", 0.5], linePale: 0.05, eaves: 0.9 },
  /** Red glass whose corners are red lines at night. A front holds whole groups of six bays, so a line falls on each corner. */
  red: { bay: 2.3, floor: 2.05, pane: [0.05, 0.95, 0.1, 0.95], glass: "#a82434", gloss: 0.52, power: 0.62, piers: [6, 0.3, 0.05], fin: [0.5, "#ff1c1c", 1.3], eaves: 0.3 },
  blue: { bay: 2.3, floor: 2.1, pane: [0.03, 0.97, 0.05, 0.96], glass: "#3a78bd", gloss: 0.78, power: 0.8, cool: 0.1, eaves: 0.4 },
  /** The same glass where every room is lit: the bright floors at the top of a tower. */
  lounge: { mode: "halls", bay: 2.3, floor: 2.1, pane: [0.06, 0.94, 0.12, 0.92], glass: "#3a78bd", gloss: 0.7, power: 0.85, cool: 0.1, eaves: 0.4 },
  teal: { bay: 2.2, floor: 2.1, pane: [0.05, 0.95, 0.12, 0.92], glass: "#2f8078", gloss: 0.55, power: 0.4, piers: [3, 0.24, 0.1], eaves: 0.4 },
  /** Decks for cars: open floors with rows of white lamps. */
  decks: { mode: "lamps", bay: 3.2, floor: 1.7, pane: [0.05, 0.95, 0.4, 0.9], glass: "#2c2b2a", gloss: 0, power: 0.5, cool: 1, piers: [3, 0.18, 0] },
  /** Glass fronts of lobbies and casinos: bright and warm. */
  lobby: { mode: "halls", bay: 2.2, floor: 4.6, pane: [0.07, 0.93, 0.04, 0.88], glass: "#7a6a52", gloss: 0.3, power: 1.0, piers: [3, 0.3, 0.1], eaves: 0.6 },
  /** Dark glass with upright threads of white light before it. */
  threads: { bay: 1.5, floor: 4, pane: [0.02, 0.98, 0.04, 0.96], glass: "#3d4657", gloss: 0.5, power: 0.4, cool: 0.5, piers: [1, 0.1, 0.4], fin: [0.13, "#cfdcff", 1.5] },
  /** Shops: one colour of light for each. */
  shops: { mode: "halls", bay: 3.4, floor: 4, pane: [0.08, 0.92, 0.06, 0.8], glass: "#6f6a64", gloss: 0.3, power: 1.1, cool: 0.45, eaves: 0.4 },
  /** Marquees and porches: rows of round lamps, and light that runs along them. */
  bulbs: { mode: "running", bay: 0.9, floor: 0.9, pane: [0.22, 0.78, 0.22, 0.78], power: 1.5 },
  /** Towers far behind the row. */
  far: { bay: 2.8, floor: 2.6, pane: [0.24, 0.76, 0.24, 0.76], power: 0.6, eaves: 0.4 },
  farGlass: { bay: 2.8, floor: 2.4, pane: [0.05, 0.95, 0.12, 0.92], glass: "#6d8296", gloss: 0.6, power: 0.4, eaves: 0.4 },
  neon: { mode: "neon", bay: 1, floor: 1 },
  screen: { mode: "screen", bay: 1, floor: 1 },
  sign: { mode: "sign", bay: 1, floor: 1 },
  ground: { mode: "ground", bay: 1, floor: 1 },
} as const satisfies Record<string, Style>;

export type StyleName = keyof typeof STYLES;
export const styleOf = (name: StyleName): Style => STYLES[name];
export const STYLE_NAMES = Object.keys(STYLES) as StyleName[];

/** Shapes that a sign of neon may show. None is a letter or somebody's mark. */
export const SIGNS = ["waves", "star", "arrows", "fan", "diamond", "moon", "stripes"] as const;
export type SignName = (typeof SIGNS)[number];

/** Rows of four numbers that each style takes in the table. */
export const ROWS = 8;

/** The table as the material reads it. towers-material.ts names the same rows. */
export function styleTable(): Vector4[] {
  const light = (hex: string, power = 1): [number, number, number] => {
    const c = new Color(hex).multiplyScalar(power);
    return [c.r, c.g, c.b];
  };
  return STYLE_NAMES.flatMap((name) => {
    const s = styleOf(name);
    const [every, thick, dashes] = s.lines ?? [1, 0, 0];
    const [group, wide, lift] = s.piers ?? [1, 0, 0];
    const [finWide, finHex, finPower] = s.fin ?? [0, "#000000", 0];
    return [
      new Vector4(...(s.pane ?? [0, 0, 0, 0])),
      new Vector4(...light(s.glass ?? "#4a525a"), s.gloss ?? 0.25),
      new Vector4(MODE[s.mode ?? "rooms"], s.power ?? 0, s.cool ?? 0, s.arch ?? 0),
      new Vector4(group, wide, lift, s.strips ?? 0),
      new Vector4(every, thick, dashes, s.linePale ?? 0),
      new Vector4(...light(...(s.lineGlow ?? ["#000000", 0])), s.eaves ?? 0),
      new Vector4(...light(finHex, finPower), finWide),
      new Vector4(s.fall ?? 0.07, s.rest ?? 0.16, 0, 0),
    ];
  });
}
