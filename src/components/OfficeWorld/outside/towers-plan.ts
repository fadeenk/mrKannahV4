import { Color, type BufferGeometry } from "three";
import type { Footprint, Paint } from "./facade-writer.ts";
import type { Light } from "./feet-writer.ts";
import { DIRECTION, RAIL_EYE, standOf, STREET_Y, type Stand } from "./layout.ts";
import { RowFeet } from "./row-feet.ts";
import { colorOf, m, PROUD, type Spot, type Zone } from "./row-writer.ts";
import type { Look, Point3 } from "./shape-writer.ts";
import type { StyleName } from "./towers-styles.ts";

/** Everything is drawn for DIRECTION 1. The finished shapes are turned over when the row stands the other way round. */
const placeOf = (id: string): Stand => {
  const stand = standOf(id);
  return { ...stand, x: DIRECTION === 1 ? stand.x : 2 * RAIL_EYE[0] - stand.x };
};
export const turned = (x: number): number => (DIRECTION === 1 ? x : 2 * RAIL_EYE[0] - x);

const GOLD: Light = ["#ffc274", 1];
const WARM: Light = ["#ffb35c", 0.8];

/** One slim tower of the old skyline: steps of [real height, width, and how far it stands back]. */
type Slim = { dx: number; dz: number; style: StyleName; hex: string; light: Light; steps: readonly (readonly [real: number, wide: number])[] };

/** The hotels between the six keys. */
export class TowersPlan extends RowFeet {
  /** What is written between two calls belongs to one hotel. */
  readonly parts = new Map<string, { from: number; to: number }>();

  constructor() {
    super(1905);
  }

  /** Places round a stand: metres to the viewer's left and away from the viewer. `share` 1 turns it fully to the rail. */
  private facing({ x, z }: Stand, share: number): (left: number, back: number) => Spot {
    const turn = Math.atan2(x - RAIL_EYE[0], z - RAIL_EYE[2]) * share;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return (left, back) => [x + left * c + back * s, z - left * s + back * c];
  }

  /** Teeth on the edge of a wall. */
  private battlement(front: readonly [Spot, Spot], y: number, wide: number, high: number, paint: Paint): void {
    const long = Math.hypot(front[1][0] - front[0][0], front[1][1] - front[0][1]);
    const teeth = Math.round(long / wide / 2);
    for (let i = 1; i < teeth - 1; i++) this.stack(this.along(front, (i + 0.25) / teeth, (i + 0.75) / teeth, 0.5), 1.2, [{ to: y + high, paint }], { from: y, lid: "#e4dfd2" });
  }

  /** Two wings of gold glass that open toward the viewer, under a white band. Its fins are thin orange lines at night. */
  private goldHotel(stand: Stand): void {
    const at = this.facing(stand, 0.5);
    const front = [at(54, -8), at(12, 6), at(4, 9.5), at(-5, 9.5), at(-13, 6), at(-48, -7)];
    const top = stand.high;
    this.stack(front, 10, [
      { to: 5, paint: this.paint("lobby", "#cdb88e", ["#ffb45e", 0.8]) },
      { to: top - 6.2, paint: this.paint("gold", "#d8b768", ["#ff7a28", 0.1]) },
      { to: top - 5.4, paint: this.paint("plain", "#6d5c3c", ["#ff7a28", 0.8]) },
      { to: top, paint: this.paint("plain", "#f1ecdf", ["#ff8a45", 0.17]), out: 0.7 },
    ], { lid: "#d9d2c2" });
    for (const [i, from, to] of [[0, 0.12, 0.62], [4, 0.36, 0.86]] as const) {
      const wing = [front[i], front[i + 1]] as const;
      this.panel(this.along(wing, from, to, 0.7 + PROUD), top - 5.1, top - 0.5, "waves", ["#fff0d2", 1.9], "#7a5f35", 1);
    }
    const [hx, hz] = at(0, 14);
    this.shapes.box([hx - 7, hx + 7], [STREET_Y + top, STREET_Y + top + 2.4], [hz - 3, hz + 3], { color: new Color("#cfc8b8"), wash: 0.1 });
  }

  /** Two white slabs with blue caps, and between them a toy castle with coloured cones. */
  private castle(stand: Stand): void {
    const { shapes } = this;
    const at = this.facing(stand, 0.5);
    const body = m(72);
    const top = stand.high;
    const white = this.paint("castle", "#f1efe8", ["#fff1d6", 0.5]);
    const roofs = (hex: string, light: string, eaves: number): [Look, Look] => [
      { color: new Color(hex), glow: colorOf(light, eaves), wash: 0.3 },
      { color: new Color(hex), glow: colorOf(light, eaves * 0.22), wash: 0.1 },
    ];
    const [caps, capTops] = roofs("#1f6fb8", "#1c46ff", 0.95);
    const pinnacle: Look = { color: new Color("#d8b45a"), glow: colorOf("#ffd27a", 0.4) };
    // Both slabs keep off the ground of the pyramid before them.
    for (const front of [[at(37, 37), at(9, 23)], [at(-6, 22), at(-34, 40)]] as const) {
      this.stack(front, 9, [
        { to: body - 1.4, paint: { ...white, seed: this.rnd() } },
        { to: body, paint: this.paint("plain", "#f4f1ea", ["#fff1d6", 0.55]), out: 0.5 },
      ], { lid: "#cfcabd" });
      this.battlement(front, body, 1.5, 1.1, this.paint("plain", "#f4f1ea", ["#fff1d6", 0.4]));
      // Square stair towers with steep caps stand on both ends of a slab.
      for (const t of [0.03, 0.97]) {
        const [[cx, cz]] = this.along(front, t, t, 1.6);
        this.stack(this.arc(cx, cz, 3.1, 8), 3.1, [
          { to: body - 1.2, paint: this.paint("castle", "#f1efe8", ["#fff1d6", 0.6]) },
          { to: body + 0.6, paint: this.paint("plain", "#f4f1ea", ["#fff1d6", 0.55]), out: 0.6 },
        ], { round: true, smooth: true });
        shapes.rod([cx, STREET_Y + body + 0.5, cz], [cx, STREET_Y + top, cz], 4, caps, 1.5, 8, capTops);
      }
    }
    const [hx, hz] = at(1.3, 0);
    const spire = (dx: number, dz: number, r: number, high: number, tip: number, hex: string, glow: string): void => {
      const [sx, sz] = [hx + dx, hz + dz];
      // Lamps on the wall before it light its foot.
      this.stack(this.arc(sx, sz, r * 0.74, 10), r * 0.74, [
        { to: high - r * 0.7, paint: this.paint("castle", "#efe0c2", ["#ffbe74", 1.1]) },
        { to: high + r * 0.35, paint: this.paint("plain", "#f4e8cf", ["#ffcf90", 0.6]), out: r * 0.24 },
      ], { round: true, smooth: true, from: 8 });
      const [eaves, end] = roofs(hex, glow, 0.8);
      shapes.rod([sx, STREET_Y + high + r * 0.3, sz], [sx, STREET_Y + tip, sz], r * 1.08, eaves, 0.08, 12, end);
      shapes.rod([sx, STREET_Y + tip - 0.5, sz], [sx, STREET_Y + tip + 1.7, sz], 0.18, pinnacle, 0.1, 3);
    };
    spire(0, 8, 4.4, 24.5, 37, "#d8413c", "#ff3a1c");
    spire(6.8, 10, 3.3, 22, 34, "#cfa646", "#ffb02e");
    spire(-7.4, 6.5, 3.1, 19, 29, "#cfa646", "#ffb02e");
    spire(10.4, 1, 3.7, 15, 26, "#2e93d4", "#1d52ff");
    spire(-11.4, 0.5, 3.7, 15.5, 26.5, "#2e93d4", "#1d52ff");
    spire(4.6, 0, 3.3, 14.5, 22.5, "#c8323e", "#ff3a1c");
    spire(-5, -0.5, 3, 13, 20.5, "#c8323e", "#ff3a1c");
    const wall = [[hx + 13.8, hz - 6], [hx - 15.5, hz - 6]] as const;
    this.stack(wall, 9, [{ to: 5.6, paint: this.paint("arcade", "#efe0c2", ["#ffb866", 0.9]) }, { to: 11, paint: this.paint("plain", "#efe0c2", ["#ffb866", 0.75]), carry: true }], { lid: "#cfc3a8" });
    this.battlement(wall, 11, 1.4, 1.2, this.paint("plain", "#efe0c2", ["#ffb866", 0.6]));
    this.panel([[hx + 5.5, hz - 6 - PROUD], [hx - 5.5, hz - 6 - PROUD]], 6.4, 10.4, "screen", ["#fff2e2", 0.9]);
  }

  /** Eleven slim towers close together, all different, and a red coaster along their feet. */
  private littleManhattan({ x, z }: Stand): void {
    const { shapes } = this;
    const white: Light = ["#fff4e4", 0.62];
    const slim: readonly Slim[] = [
      // Behind the cones of the castle, which would flicker in its wall.
      { dx: 34.5, dz: 12, style: "teal", hex: "#2f6b66", light: ["#8fd8c8", 0.22], steps: [[82, 7.5]] },
      { dx: 21, dz: 0, style: "pilasters", hex: "#efe5d4", light: white, steps: [[104, 11], [125, 8.4], [137, 5.8]] },
      { dx: 11.6, dz: 1, style: "grid", hex: "#7a2b37", light: ["#ffb070", 0.4], steps: [[100, 7]] },
      { dx: 3.4, dz: 4, style: "pilasters", hex: "#d49d8c", light: ["#ffc690", 0.5], steps: [[108, 9.4], [112.8, 7.4]] },
      { dx: 0.5, dz: -4, style: "ribbons", hex: "#d9e0e6", light: ["#dfe9ff", 0.4], steps: [[66, 7]] },
      { dx: -5, dz: 7, style: "blades", hex: "#3a4048", light: ["#a8c0ff", 0.12], steps: [[91.4, 7]] },
      { dx: -8.4, dz: -3, style: "punched", hex: "#e6d5b6", light: ["#ffd092", 0.75], steps: [[70, 6.6], [78, 5]] },
      { dx: -13, dz: 2, style: "pilasters", hex: "#d9b48f", light: ["#ffb35c", 0.85], steps: [[92, 8.2], [104, 6.4], [112.8, 4.4]] },
      { dx: -20.6, dz: 0, style: "ribbons", hex: "#8d745a", light: ["#ffb35c", 0.45], steps: [[91.4, 7.2]] },
      { dx: -28, dz: 3, style: "pilasters", hex: "#eee3d2", light: white, steps: [[108, 8.4], [126.8, 7]] },
      { dx: -34.5, dz: -1, style: "punched", hex: "#d9caae", light: ["#ffcf6a", 1], steps: [[80, 6.4]] },
    ];
    for (const { dx, dz, style, hex, light, steps } of slim) {
      let from = 0;
      for (const [i, [real, wide]] of steps.entries()) {
        const front: readonly [Spot, Spot] = [[x + dx + wide / 2, z + dz + i * 1.1], [x + dx - wide / 2, z + dz + i * 1.1]];
        // Lamps stand again on each step, so a tower gets brighter toward its top.
        this.stack(front, 9 - i * 1.6, [
          { to: m(real) - 1.1, paint: this.paint(style, hex, light) },
          { to: m(real), paint: this.paint("plain", hex, [light[0], light[1] * 1.7]), out: 0.35 },
        ], { from, lid: "#9a9184" });
        from = m(real);
      }
    }
    const lit: Look = { color: new Color("#e6e0d2"), glow: colorOf("#f2f1ff", 0.62) };
    const drum = (dx: number, dz: number, y0: number, y1: number, r0: number, r1: number, look = lit): void => shapes.drum(x + dx, z + dz, STREET_Y + m(y0), STREET_Y + m(y1), r0, r1, look, 8);
    drum(21, 6, 137, 144, 2.1, 1.3);
    shapes.rod([x + 21, STREET_Y + m(144), z + 6], [x + 21, STREET_Y + m(161), z + 6], 0.55, lit, 0.16, 5);
    // A silver crown of steps, and a needle.
    drum(-28, 7, 126.8, 133, 3.4, 2.9);
    drum(-28, 7, 133, 139, 2.6, 1.9);
    drum(-28, 7, 139, 144, 1.7, 0.9);
    shapes.rod([x - 28, STREET_Y + m(144), z + 7], [x - 28, STREET_Y + m(152.4), z + 7], 0.6, lit, 0.1, 5);
    // Two humps on the pink one, a lantern on the cream one.
    const warm: Look = { color: new Color("#d49d8c"), wash: 0.8, glow: colorOf("#ffb070", 0.12) };
    drum(5.6, 8, 112.8, 118, 1.7, 0.9, warm);
    drum(1.2, 8, 112.8, 118, 1.7, 0.9, warm);
    drum(-8.4, 0, 78, 83, 1.7, 1.5, { color: new Color("#efe2c4"), glow: colorOf("#ffd9a0", 0.9) });
    drum(-8.4, 0, 83, 88, 1.8, 0.2, { color: new Color("#5f8f7c"), glow: colorOf("#8fe0c0", 0.12) });

    // Low houses with gables and a fan of neon at their feet.
    this.shops(x + 34, x + 13, z - 9, 7, 6.6, "#b9604a", ["#ff7a2e", 1.7]);
    this.box(x + 11, x - 4, z - 10, 8, [
      { to: 5.4, paint: this.paint("arcade", "#e9dcc0", ["#ffd092", 0.9]) },
      { to: 8.6, paint: this.paint("plain", "#e9dcc0", ["#ffd092", 0.8]), carry: true },
      { to: 9.6, paint: this.paint("plain", "#7fb09c", ["#a8ffd8", 0.5]), out: 0.5 },
    ], "#6f9a88");
    this.panel([[x + 8.4, z - 10 - PROUD], [x - 1.4, z - 10 - PROUD]], 8.8, 13.6, "fan", ["#ffb52e", 2]);
    this.shops(x - 6, x - 35, z - 9, 7, 6, "#a88a6c", ["#ff3b3b", 1.6]);
    // A small green figure with a torch, on its own block of stone.
    const [sx, sz] = [x - 15, z - 17];
    const copper: Look = { color: new Color("#8fbfa8"), glow: colorOf("#c8ffe6", 0.42), wash: 0.8 };
    const stone: Look = { color: new Color("#dccfb4"), glow: colorOf("#fff0d0", 0.24), wash: 0.8 };
    shapes.box([sx - 2.6, sx + 2.6], [STREET_Y, STREET_Y + 2.4], [sz - 2.6, sz + 2.6], stone);
    shapes.rod([sx, STREET_Y + 2.4, sz], [sx, STREET_Y + 7, sz], 2.3, stone, 1.8, 4);
    shapes.rod([sx, STREET_Y + 7, sz], [sx, STREET_Y + 12.6, sz], 1.5, copper, 0.75, 7);
    shapes.ball(sx, STREET_Y + 13.3, sz, 0.75, copper, 6, 4);
    shapes.rod([sx - 0.6, STREET_Y + 12, sz], [sx - 1.6, STREET_Y + 15.4, sz], 0.42, copper, 0.3, 4);
    shapes.ball(sx - 1.6, STREET_Y + 15.9, sz, 0.5, { color: new Color("#d8b45a"), glow: colorOf("#ffcf6a", 2.4) }, 5, 4);

    const rail: Look = { color: new Color("#b32a30"), glow: colorOf("#ff2b22", 0.5) };
    const post: Look = { color: new Color("#d9d4c8"), wash: 0.3 };
    const zz = z - 17;
    const hills = [[33.5, 6], [31.5, 15], [29.6, 18.5], [27.6, 15.5], [25, 9], [22, 9.5], [18, 15], [14, 20.5], [10.5, 20], [6.5, 12], [3, 7.5], [-3, 9], [-8, 7.4], [-15, 7.4], [-20, 9], [-24, 14], [-27, 16.5], [-30.5, 14], [-36, 6]] as const;
    shapes.tube(hills.map(([dx, y]): Point3 => [x + dx, STREET_Y + y, zz]), 0.55, rail, 4);
    shapes.tube(Array.from({ length: 15 }, (_, i): Point3 => [x - 9 + Math.sin((i / 14) * Math.PI * 2) * 5.2, STREET_Y + 13 - Math.cos((i / 14) * Math.PI * 2) * 5.6, zz + 1.6 - (i / 14) * 3.2]), 0.55, rail, 4);
    for (const [dx, y] of hills) if (y > 8) shapes.rod([x + dx, STREET_Y, zz], [x + dx, STREET_Y + y - 0.5, zz], 0.3, post, 0.3, 3);
  }

  /** Long, low and all one colour: a bent slab whose floors burn emerald, with a stair of terraces at one end. */
  private greenSlab(stand: Stand): void {
    const { x, z } = stand;
    const [top, step] = [stand.high, m(89.3 / 10)];
    const glow: Light = ["#14e07a", 0.5];
    const zones = (to: number, crown: number): Zone[] => [
      { to: 3.2, paint: this.paint("lobby", "#2f5f55", ["#8cffc8", 0.4]) },
      { to: to - crown, paint: this.paint("emerald", "#1f6a5c", glow) },
      { to, paint: this.paint("plain", "#1d6a5a", ["#16f088", 0.62]) },
    ];
    const lid = "#3f6f63";
    // A dark strip marks the bend, so that one sees two wings. It lies flush: a real slot would be too shallow for the depth.
    this.stack([[x - 0.2, z - 1.4], [x - 27, z - 3]], 9, zones(top, 3), { lid });
    this.stack([[x + 14, z + 3], [x + 1.2, z - 1.2]], 9, zones(top - 0.01, 3), { lid });
    this.stack([[x + 1.2, z - 1.2], [x - 0.2, z - 1.4]], 9, [{ to: top - 1.2, paint: this.paint("plain", "#12332d", ["#14e07a", 0.12]) }], { lid });
    for (let k = 0; k < 5; k++) this.stack([[x + 16.8 + k * 2.8, z + 4 + k * 0.9], [x + 14 + k * 2.8, z + 3 + k * 0.9]], 9, zones(top - (k + 1) * step, 0.9), { lid });
    this.panel([[x - 6, z - 1.8 - PROUD], [x - 18, z - 2.5 - PROUD]], top - 7.2, top - 0.6, "fan", ["#ffc22e", 1.9], "#14433a", 1);
  }

  /** Two crescents of pale glass, each under a white burning band. */
  private curvedPair({ x, z, wide, high }: Stand): void {
    const w = wide / 2;
    // The tall one stands left of the twin glass, which would hide it.
    const near = this.bow([x + w, z - 7], [x + w * 0.66, z + 8], [x + w * 0.36, z + 1], 8);
    const far = this.bow([x + w * 0.42, z + 18], [x, z], [x - w * 0.45, z + 21], 8);
    for (const [front, top] of [[near, m(158)], [far, high]] as const) {
      const wall = "#a9b8c2";
      this.stack(front, 10, [
        { to: 9, paint: this.paint("curtain", wall, ["#8a5cff", 0.85]) },
        { to: top - 5.4, paint: this.paint("curtain", wall, ["#9db8ff", 0.1]) },
        { to: top - 4.7, paint: this.paint("plain", "#56636e", ["#ffffff", 0.1]) },
        { to: top - 0.6, paint: this.paint("plain", "#eef2f4", ["#fbfaf2", 0.8]), out: 0.5 },
        { to: top, paint: this.paint("plain", "#cfd8dd", ["#fbfaf2", 0.4]), out: 0.5 },
      ], { smooth: true, lid: "#a9b3ba" });
    }
  }

  /** Two towers of black glass. Their floors end in blades with short runs of blue light. */
  private twinGlass({ x, z, wide }: Stand): void {
    const top = m(186);
    const box: Light = ["#dfeaff", 1.5];
    for (const [dx, dz, seed, sign] of [[wide * 0.27, -3, 0.2, "moon"], [-wide * 0.27, 6, 0.7, "diamond"]] as const) {
      const front: Spot[] = [[x + dx + 8.6, z + dz + 1.6], [x + dx + 2, z + dz], [x + dx - 8.4, z + dz + 2.4]];
      this.stack(front, 13, [
        { to: top - 6.4, paint: { ...this.paint("blades", "#23282f", ["#8fb4ff", 0.1]), seed } },
        { to: top - 0.9, paint: this.paint("plain", "#1b1f26", ["#8fb4ff", 0.1]) },
        { to: top, paint: this.paint("neon", "#2a3038", ["#cfe0ff", 1.5]) },
      ], { lid: "#30343a" });
      this.panel([[x + dx + 1, z + dz - PROUD], [x + dx - 7.2, z + dz + 1.9 - PROUD]], top - 6.2, top - 1.2, sign, box, "#1b1f26", 1);
    }
    // Its hall: a black glass box behind threads of white light.
    this.box(x + 21, x - 21, z - 14, 16, [
      { to: 11.4, paint: this.paint("threads", "#2b3038", ["#a8c4ff", 0.2]) },
      { to: 12.8, paint: this.paint("neon", "#22262c", ["#7fb8ff", 1.6]), out: 0.6 },
    ], "#3c4046");
    this.panel([[x + 17, z - 14 - PROUD], [x + 6, z - 14 - PROUD]], 4.6, 10.6, "screen", ["#ffffff", 0.9]);
  }

  /**
   * A wide shallow curve behind the lake: pale stone with windows in pairs, white ledges that lamps burn on, and tall
   * round-headed windows under its roof. Its lantern is left out: among the jets it looks like a church.
   */
  private lakeHotel({ x, z }: Stand): void {
    const lid = "#7fa09a";
    const [wall, ledge]: [string, string] = ["#d6ae74", "#ece4d0"];
    const lamps: Light = ["#ffc67c", 1.9];
    const eaves: Light = ["#ffd397", 0.62];
    const [line1, line2, wing, roof] = [m(26), m(84), m(106), m(125)];
    const lower = (): Zone[] => [
      { to: line1, paint: this.paint("pairs", "#c79c68", ["#ffc67c", 0.45]) },
      { to: line1 + 1.1, paint: this.paint("plain", ledge, ["#ffd9a0", 0.22]), out: 0.8 },
      { to: line2 - 1.5, paint: this.paint("pairs", wall, lamps) },
      { to: line2, paint: this.paint("plain", ledge, ["#ffd9a0", 0.34]), out: 0.8 },
    ];
    const upper = (to: number): Zone => ({ to, paint: this.paint("pairs", "#e0c594", ["#ffc67c", 2.3]) });
    const cornice = (to: number): Zone[] => [
      { to: to - 1.1, paint: this.paint("plain", ledge, eaves), out: 0.6 },
      { to, paint: this.paint("plain", "#f1ebdb", eaves), out: 1.7 },
    ];
    const left = this.bow([x + 57, z - 14], [x + 32, z + 5], [x + 6, z + 7], 8);
    const right = left.map(([px, pz]): Spot => [2 * x - px, pz]).reverse();
    for (const [front, side] of [[left, 0], [right, 1]] as const) {
      const [end, long] = side === 0 ? [front.slice(0, 3), front.slice(2)] : [front.slice(6), front.slice(0, 7)];
      this.stack(end, 12, [...lower(), upper(wing - 2.2), ...cornice(wing)], { lid });
      this.stack(long, 13, [...lower(), upper(wing - 1.6), { to: roof - 2.4, paint: this.paint("arches", "#e2c898", ["#ffc67c", 0.95]) }, ...cornice(roof)], { lid });
      // A hipped roof of green copper stands back from each cornice.
      const ridge = end.map(([px, pz]): Spot => [px, pz + 3]);
      this.stack(ridge, 7, [{ to: wing + 1.8, paint: this.paint("plain", lid, ["#ffd9a0", 0.1]) }], { from: wing, lid });
    }
    // The middle bay has straight sides, so that it leaves the wall along a clear line.
    const middle: Spot[] = [[x + 7, z + 3.4], [x + 3.6, z + 1.2], [x - 3.6, z + 1.2], [x - 7, z + 3.4]];
    this.stack(middle, 10, [...lower(), upper(wing - 1.6), { to: roof - 0.6, paint: this.paint("arches", "#e3d3b0", ["#ffc67c", 1.1]) }, ...cornice(roof + 1.4)], { lid });
    this.shapes.drum(x, z + 11, STREET_Y + roof + 1.4, STREET_Y + roof + 3.2, 6.6, 3.4, { color: new Color(lid), wash: 0.3 }, 14);
  }

  /** Slim ivory temple fronts with gables, purple light at their feet. */
  private romanHotel({ x, z, high }: Stand): void {
    const { shapes } = this;
    // The temples stand beside the lake hotel, never before it.
    const lake = placeOf("lake-hotel");
    const from = Math.min(x + 24, lake.x - lake.wide / 2);
    const lid = "#b0604a";
    const ivory: Look = { color: new Color("#f0e6d2"), glow: colorOf("#ffc88a", 0.12), wash: 0.5 };
    for (const [dx, dz, wide, top] of [[-6.4, 10, 12.6, m(105.2)], [-20, 2, 15, high], [-33.2, 6, 12.6, m(106.7)]] as const) {
      const front: readonly [Spot, Spot] = [[from + dx + wide / 2, z + dz], [from + dx - wide / 2, z + dz]];
      const y = top - 5;
      this.stack(front, 16, [
        { to: 7.6, paint: this.paint("arcade", "#e6dac2", ["#9a55ff", 0.8]) },
        { to: 8.6, paint: this.paint("plain", "#f0e6d2", ["#b98cff", 0.4]), out: 3 },
        { to: y - 7, paint: this.paint("strips", "#ecdcbd", ["#ffc27c", 0.6]), out: 0 },
        { to: y - 5.8, paint: this.paint("plain", "#f0e6d2", ["#ffd9a8", 0.45]), out: 3 },
        { to: y - 1.4, paint: this.paint("punched", "#eadfca", ["#ffc88a", 0.7]) },
        { to: y, paint: this.paint("plain", "#f4ecda", ["#ffd9a8", 0.62]), out: 1.2 },
      ], { lid });
      const [l, r, zz, up] = [front[0][0] + 1.2, front[1][0] - 1.2, z + dz - 1.4, STREET_Y + top];
      const eave = STREET_Y + y;
      const middle = (l + r) / 2;
      shapes.face([[l, eave, zz], [r, eave, zz], [middle, up, zz]], ivory);
      const tiles: Look = { color: new Color(lid), wash: 0.25 };
      shapes.face([[l, eave, zz], [middle, up, zz], [middle, up, zz + 17], [l, eave, zz + 17]], tiles);
      shapes.face([[middle, up, zz], [r, eave, zz], [r, eave, zz + 17], [middle, up, zz + 17]], tiles);
      // The field of the gable lies in shadow, and a round gold shield hangs in it.
      shapes.ball(middle, eave + 1.9, zz - 1, 1.1, { color: new Color("#d8b45a"), glow: colorOf("#ffb648", 1.3) }, 8, 4);
      for (let k = 0; k < 5; k++) {
        const px = l - 0.4 + ((r - l + 0.8) * (k + 0.5)) / 5;
        shapes.rod([px, STREET_Y + 8.6, z + dz - PROUD], [px, STREET_Y + y - 7, z + dz - PROUD], 0.78, ivory, 0.66, 7);
      }
    }
    this.box(from - 1, from - 41, z - 10, 9, [
      { to: 5, paint: this.paint("arcade", "#e6dac2", ["#a864ff", 0.6]) },
      { to: 6.4, paint: this.paint("plain", "#f0e6d2", ["#c79aff", 0.4]), out: 0.8 },
    ], "#b9ab93");
  }

  /** A pale palace: white piers with blue strips of glass, arches under the roof, and a middle part that stands higher. */
  private campanileHotel(stand: Stand): void {
    const at = this.facing(stand, 0.4);
    const top = stand.high;
    const lid = "#c9b79a";
    const stone = "#f0dfc2";
    const zones = (to: number): Zone[] => [
      { to: 7.4, paint: this.paint("arcade", stone, GOLD) },
      { to: 8.4, paint: this.paint("plain", stone, WARM), out: 0.7 },
      { to: to * 0.58, paint: this.paint("strips", stone, ["#ffd094", 0.5]) },
      { to: to * 0.58 + 1, paint: this.paint("plain", stone, ["#ffd9a4", 0.4]), out: 0.7 },
      { to: to - 9.4, paint: this.paint("strips", stone, ["#ffd094", 0.42]) },
      { to: to - 8.6, paint: this.paint("plain", stone, ["#ffd9a4", 0.5]), out: 0.7 },
      { to: to - 2.4, paint: this.paint("arches", stone, ["#ffd9a4", 0.95]) },
      { to: to - 1.2, paint: this.paint("plain", stone, ["#ffdfb0", 0.7]), out: 0.8 },
      { to, paint: this.paint("plain", "#f7f0e0", ["#ffdfb0", 0.8]), out: 1.7 },
    ];
    // Its left wing is the shorter one, because the temples stand beside it.
    this.stack([at(24.5, -5.4), at(9, 2)], 13, zones(top - 5), { lid });
    this.stack([at(-9, 2), at(-30, -8)], 13, zones(top - 5), { lid });
    this.stack([at(9.6, -2), at(-9.6, -2)], 16, zones(top - 1.6), { lid });
    this.stack([at(7.4, 1.6), at(-7.4, 1.6)], 11, [{ to: top, paint: this.paint("plain", stone, ["#ffdfb0", 0.6]) }], { from: top - 1.6, lid });
    this.panel([at(6.4, -2 - PROUD), at(-6.4, -2 - PROUD)], top * 0.58 + 3.4, top * 0.58 + 9, "star", ["#ff8a3c", 1.9], "#5a2c1c", 1);
  }

  /** Two sails of bronze glass with thin warm lines. The top edge of each sweeps up. */
  private bronzePair({ x, z }: Stand): void {
    const sails = [
      { front: this.bow([x + 33, z + 12], [x + 18, z - 10], [x + 1.5, z + 3], 9), from: 160, to: 187, seed: 0.3 },
      { front: this.bow([x - 2, z + 8], [x - 16, z - 9], [x - 30, z + 12], 9), from: 168, to: 192, seed: 0.8 },
    ];
    for (const { front, from, to, seed } of sails) {
      const top = (t: number): number => m(from + (to - from) * t ** 1.7);
      this.stack(front, 5, [
        { to: 4.6, paint: this.paint("lobby", "#7a5238", ["#ffbd72", 0.7]) },
        { to: (t) => top(t) - 2.4, paint: { ...this.paint("bronze", "#5c3b2c", ["#ff9d4a", 0.12]), seed } },
        { to: (t) => top(t) - 0.7, paint: this.paint("plain", "#4a2f22", ["#ff9d4a", 0.16]) },
        { to: top, paint: this.paint("neon", "#6b4a34", ["#ffcf90", 1.3]) },
      ], { smooth: true, lid: "#4a3024" });
      // A dark upright strip at the high end carries its sign: one stroke of light, no word.
      const last = front.length - 1;
      const edge = [front[last - 4], front[last - 2]] as const;
      this.panel(this.along(edge, 0, 1, PROUD), top(0.56) - 6.6, top(0.56) - 2.2, "waves", ["#ffe9c0", 2], "#3c261b", 0.8);
    }
  }

  /** Dark red glass with red lit edges and one very large screen. */
  private redGlass(stand: Stand): void {
    const at = this.facing(stand, 0.45);
    const high = stand.high;
    // The bronze sails hide its left end, so its screen hangs on the part that one sees.
    const front = [at(28, -1), at(8.5, 5.6), at(-6, 1), at(-20, 7)];
    const zones = (to: number): Zone[] => [
      { to: 5, paint: this.paint("lobby", "#7a2a2e", ["#ff8060", 0.7]) },
      { to: to - 3, paint: this.paint("red", "#7c1c28", ["#ff3030", 0.16]) },
      { to: to - 0.9, paint: this.paint("plain", "#8c1f2c", ["#ff2626", 0.5]) },
      { to, paint: this.paint("neon", "#6e1822", ["#ff2020", 2]) },
    ];
    this.stack(front.slice(0, 2), 9, zones(high - 4), { lid: "#5a2028" });
    this.stack(front.slice(1, 4), 9, zones(high), { lid: "#5a2028" });
    this.panel(this.along([front[1], front[2]], 0.08, 0.92, PROUD), 46, 72, "screen", ["#ffffff", 0.95], "#1d1c22", 1.6);
    this.panel(this.along([front[1], front[2]], 0.2, 0.8, PROUD), high - 9.4, high - 3.6, "arrows", ["#ff5a4a", 1.8], "#4c121a", 1);
  }

  /** The tallest hotel: deep blue glass, one white band, three bright floors and a ring of blue-white light. */
  private blueGlass(stand: Stand): void {
    const at = this.facing(stand, 0.5);
    const { high, wide } = stand;
    const w = wide / 2;
    const front = this.bow(at(w, 18), at(0, -3), at(-w, 16), 10);
    const top = high - 3.8;
    this.stack(front, 12, [
      { to: 6, paint: this.paint("lobby", "#c9c4b8", ["#ffe0b0", 0.6]) },
      { to: m(99), paint: this.paint("blue", "#23507f", ["#6fa8ff", 0.12]) },
      { to: m(102), paint: this.paint("plain", "#eef0ee", ["#cfe0ff", 0.6]), out: 0.5 },
      { to: top - 6.6, paint: this.paint("blue", "#23507f", ["#6fa8ff", 0.1]) },
      { to: top, paint: this.paint("lounge", "#3a5f86", ["#ffe2b0", 0.4]) },
    ], { smooth: true, lid: "#33506c" });
    const [cx, cz] = at(0, 17);
    this.stack(this.arc(cx, cz, 15.5, 14, 92), 15.5, [
      { to: top + 1, paint: this.paint("plain", "#dfe4e6", ["#cfe0ff", 0.2]) },
      { to: high, paint: this.paint("plain", "#f2f4f2", ["#7fb0ff", 2.2]), out: 0.8 },
    ], { from: top, round: true, smooth: true, lid: "#dfe4e6" });
    this.panel([at(w - 3, -5), at(w - 12, -6)], 3, 25.5, "screen", ["#e4f6ff", 1], "#1d1c22", 3);
  }

  /** The hotel of the tall tower: white floors with bronze glass between them, and a blind wall at its end. */
  private tallHotel({ x, z }: Stand): void {
    const top = m(65);
    this.stack([[x + 35, z + 5.4], [x + 14, z + 13], [x - 5, z + 15], [x - 24, z + 9]], 8, [
      { to: 5.6, paint: this.paint("lobby", "#d8cfbf", ["#ffc27a", 0.6]) },
      { to: top - 1.6, paint: this.paint("bronzeRibbons", "#efe9dc", ["#ffa64a", 0.8]) },
      { to: top, paint: this.paint("plain", "#f3eee3", ["#ffb868", 0.4]), out: 0.4 },
    ], { lid: "#cfc8ba" });
    this.stack([[x + 38.4, z + 4.2], [x + 35, z + 5.4]], 8, [{ to: m(68), paint: this.paint("plain", "#f3eee3", ["#ffb868", 0.3]) }], { lid: "#cfc8ba" });
  }

  build(): { blocks: BufferGeometry; shapes: BufferGeometry; triangles: number; standing: readonly Footprint[] } {
    const { blocks, shapes } = this;
    const hotels: Record<string, (stand: Stand) => void> = {
      "gold-hotel": (s) => this.goldHotel(s),
      castle: (s) => this.castle(s),
      "little-manhattan": (s) => this.littleManhattan(s),
      "green-slab": (s) => this.greenSlab(s),
      "curved-pair": (s) => this.curvedPair(s),
      "twin-glass": (s) => this.twinGlass(s),
      "lake-hotel": (s) => this.lakeHotel(s),
      "roman-hotel": (s) => this.romanHotel(s),
      "campanile-hotel": (s) => this.campanileHotel(s),
      "bronze-pair": (s) => this.bronzePair(s),
      "red-glass": (s) => this.redGlass(s),
      "blue-glass": (s) => this.blueGlass(s),
    };
    const draw = (id: string, hotel: (stand: Stand) => void): void => {
      const from = blocks.standing.length;
      hotel(placeOf(id));
      this.parts.set(id, { from, to: blocks.standing.length });
    };
    for (const [id, hotel] of Object.entries(hotels)) draw(id, hotel);
    this.feet(placeOf);
    // After the feet: its random numbers would move all of theirs.
    draw("tall-tower", (s) => this.tallHotel(s));
    const mirror = DIRECTION === 1 ? undefined : RAIL_EYE[0];
    return { blocks: blocks.geometry(mirror), shapes: shapes.geometry(mirror), triangles: blocks.triangles + shapes.triangles, standing: blocks.standing };
  }
}
