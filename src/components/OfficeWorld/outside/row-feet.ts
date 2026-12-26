import { Color } from "three";
import { FeetWriter, STONE, type Light } from "./feet-writer.ts";
import { RAIL_EYE, STREET_Y, type Stand } from "./layout.ts";
import { colorOf } from "./row-writer.ts";
import type { Look } from "./shape-writer.ts";
import { LAKE_DRIVE } from "./stream-plan.ts";

const PINK: Light = ["#ff2f7d", 1.9];
const CYAN: Light = ["#1fd0ff", 1.8];
const AMBER: Light = ["#ffae2e", 1.9];
const VIOLET: Light = ["#a050ff", 1.9];
const RED: Light = ["#ff3a2a", 1.8];
const GREEN: Light = ["#35ff9a", 1.6];

/** Degrees from straight ahead, to the viewer's left, that stay free of plain towers: the sky behind the iron tower. */
const FREE_SKY = [[7.5, 14.6]] as const;

/** The low houses before and between the hotels, the shore behind the lake, and the plain towers far behind the row. */
export class RowFeet extends FeetWriter {
  protected feet(placeOf: (id: string) => Stand): void {
    this.leftFeet();
    this.middleFeet();
    this.rightFeet();
    this.shore(placeOf("lake-hotel"), placeOf("fountains"));
    this.farTowers(placeOf("tall-tower"));
  }

  /** Before the gold hotel, beside the pyramid's foot. */
  private leftFeet(): void {
    this.decks(404, 374, 356, 20, 4);
    this.casino(368, 330, 352, 24, 8.6, "#c9a878", AMBER, "fan", ["#ffc23a", 2]);
    this.pylon(323, 347, 7, 18.5, "waves", CYAN, "#d9ceb8");
    this.shops(317, 306, 350, 13, 5.4, "#8a6f8e", PINK);
    this.palms([402, 345], [306, 342], 15, 7.4);
    this.palms([366, 380], [330, 384], 5, 8);
  }

  /** Before the little skyline and the green slab, right of the pyramid's foot. */
  private middleFeet(): void {
    this.casino(168, 141, 360, 20, 8.2, "#b48a78", PINK, "star", ["#ffd23a", 2]);
    this.pylon(136.5, 350, 6.4, 17, "arrows", RED, "#8f7f70");
    this.decks(132, 117, 364, 16, 4);
    this.shops(111, 92, 354, 14, 5.8, "#98a4ac", CYAN);
    this.palms([161, 344], [92, 341], 12, 7.4);
    this.trees([176, 392], [150, 394], 6, 2.6);
    this.palms([190, 399], [160, 402], 6, 8);
    this.bridge([126, 348], [103, 348], 5, AMBER);
    // Between the iron tower and the green slab.
    this.shops(116, 92, 384, 12, 6.4, "#bfae92", GREEN);
    this.box(150, 92, 398, 7, [
      { to: 4.6, paint: this.paint("lobby", STONE, ["#ffd092", 0.7]) },
      { to: 6.2, paint: this.paint("neon", "#3b3a34", ["#35ffb0", 1.4]), out: 0.6 },
    ]);
  }

  /** Before the bronze pair, the red and the blue glass and the tall tower: nothing here stands before the ball. */
  private rightFeet(): void {
    this.casino(-199, -232, 356, 24, 8.8, "#8d5f4c", AMBER, "waves", ["#ffb04a", 2]);
    this.pylon(-238, 348, 7.5, 21, "diamond", PINK, "#4a3a36");
    this.shops(-244, -266, 352, 15, 5.8, "#a08a9a", VIOLET);
    this.tent(-283, 366, 13, ["#ff5a9a", 1.5]);
    this.decks(-300, -330, 360, 20, 5);
    this.casino(-339, -374, 352, 24, 8.4, "#c2a27c", CYAN, "arrows", ["#ff4a3a", 1.9]);
    this.pylon(-335.5, 345, 6, 17.5, "stripes", RED, "#bdb09a");
    this.shops(-380, -402, 350, 14, 5.4, "#8f9a86", GREEN);
    this.palms([-197, 344], [-402, 340], 26, 7.4);
    this.palms([-190, 398], [-250, 404], 9, 8);
    this.trees([-256, 404], [-318, 408], 9, 2.6);
    // Halls of the hotels behind.
    this.box(-188, -256, 412, 14, [
      { to: 5, paint: this.paint("lobby", "#8a6448", ["#ffbd72", 0.8]) },
      { to: 7.2, paint: this.paint("plain", "#7a5238", ["#ffbd72", 0.6]) },
      { to: 8.2, paint: this.paint("neon", "#4a3426", ["#ffc27a", 1.3]), out: 0.8 },
    ]);
    this.box(-262, -330, 416, 13, [
      { to: 5, paint: this.paint("shops", "#a5a9ae", ["#dfe8ff", 0.6]) },
      { to: 8.6, paint: this.paint("plain", "#c6c9cb", ["#bcd0ff", 0.55]) },
      { to: 9.4, paint: this.paint("neon", "#3b4048", ["#7fb0ff", 1.5]), out: 0.8 },
    ]);
  }

  /** A round hall under a striped tent, with lamps along its ropes. */
  private tent(x: number, z: number, r: number, light: Light): void {
    const { shapes } = this;
    this.stack(this.arc(x, z, r, 14, 96), r, [
      { to: 4.6, paint: this.paint("arcade", "#efe3d6", ["#ffd092", 0.9]) },
      { to: 6, paint: this.paint("bulbs", "#a8324a", ["#ffd28a", 2.2]), out: 0.8 },
    ], { round: true });
    const [low, high] = [STREET_Y + 6, STREET_Y + 13.5];
    const looks: readonly Look[] = [
      { color: new Color("#f2e6da"), glow: colorOf("#ffd9b0", 0.42) },
      { color: new Color("#c8324e"), glow: colorOf(light[0], light[1] * 0.3) },
    ];
    const count = 20;
    for (let i = 0; i < count; i++) {
      const [a, b] = [(i / count) * Math.PI * 2, ((i + 1) / count) * Math.PI * 2];
      const at = (t: number): [number, number, number] => [x + Math.cos(t) * r, low, z + Math.sin(t) * r];
      shapes.face([at(b), at(a), [x, high, z]], looks[i % 2]);
    }
    shapes.rod([x, high - 0.4, z], [x, high + 3, z], 0.22, { color: new Color("#d8b45a"), glow: colorOf(...light) }, 0.12, 4);
  }

  /** Behind the lake and its drive: a terrace with villas, a glass hall, palms, cypresses, and the doors of the big hotel. */
  private shore({ x, z }: Stand, lake: Stand): void {
    const { shapes } = this;
    // Everything here stands behind the drive, which runs between the water and the rail.
    const back = LAKE_DRIVE.z + LAKE_DRIVE.half;
    const z0 = back + 0.8;
    const [left, right] = [x + 62, x - 62];
    // The terrace is a low plinth behind a stone rail.
    this.box(left, right, z0, 14, [{ to: 1.5, paint: this.paint("plain", "#d8cbb0", ["#ffcb8c", 0.9]) }], "#b9ab93");
    this.pavement(left, right, z0 + 0.6, z - 6, ["#ffc98a", 1.5], 1.7);
    const post: Look = { color: new Color("#e4dac4"), glow: colorOf("#ffcf96", 0.12), wash: 0.8 };
    shapes.box([right, left], [STREET_Y + 2.5, STREET_Y + 2.8], [z0, z0 + 0.4], post);
    for (let px = right + 1; px < left; px += 2) shapes.box([px - 0.22, px + 0.22], [STREET_Y + 1.5, STREET_Y + 2.5], [z0, z0 + 0.4], post);
    // Lamps on the rail, as strings of pearls from far away.
    for (let px = right + 3; px < left; px += 6) {
      shapes.rod([px, STREET_Y + 2.8, z0 + 0.2], [px, STREET_Y + 4.6, z0 + 0.2], 0.1, post, 0.1, 3);
      shapes.ball(px, STREET_Y + 4.8, z0 + 0.2, 0.34, { color: new Color("#fff2d8"), glow: colorOf("#ffd59a", 3) }, 6, 4);
    }
    const villa = (cx: number, wide: number, high: number, hex: string): void => {
      const cz = z0 + 3.8 + this.rnd() * 1.2;
      this.box(cx + wide / 2, cx - wide / 2, cz, 7, [
        { to: 5.6, paint: this.paint("arcade", hex, ["#ffc07c", 0.5]) },
        { to: high, paint: this.paint("punched", hex, ["#ffc07c", 0.45]), carry: true },
      ], "#a5563c", 1.7);
      const y = STREET_Y + high;
      const [l, r, f, b] = [cx + wide / 2 + 0.7, cx - wide / 2 - 0.7, cz - 0.7, cz + 7.4];
      const [ml, mr, mz, up] = [cx + wide / 2 - 3, cx - wide / 2 + 3, cz + 3.4, y + 2.4];
      const tiles: Look = { color: new Color("#b4603f"), glow: colorOf("#ff9a5a", 0.03), wash: 0.22 };
      shapes.face([[l, y, f], [r, y, f], [mr, up, mz], [ml, up, mz]], tiles);
      shapes.face([[l, y, b], [l, y, f], [ml, up, mz]], tiles);
      shapes.face([[r, y, f], [r, y, b], [mr, up, mz]], tiles);
      shapes.face([[r, y, b], [l, y, b], [ml, up, mz], [mr, up, mz]], tiles);
    };
    villa(x + 52, 13, 7.4, "#dcc09a");
    villa(x + 35, 10, 8.6, "#d2b08c");
    villa(x - 30, 14, 7.2, "#dfc8a2");
    villa(x - 50, 12, 8.8, "#cfae8a");
    // A hall of glass with a round roof, warm from inside.
    const hall: Light = ["#ffd9a0", 0.7];
    this.box(x + 27, x + 13, z0 + 8, 8, [{ to: 5.4, paint: this.paint("arcade", "#d6dccf", hall) }], "#9fb8ae", 1.7);
    const glass: Look = { color: new Color("#a9c4b8"), glow: colorOf("#ffd9a0", 0.3), wash: 0.3 };
    const bow = 7;
    for (let i = 0; i < bow; i++) {
      const [a, b] = [(i / bow) * Math.PI, ((i + 1) / bow) * Math.PI];
      const at = (t: number, px: number): [number, number, number] => [px, STREET_Y + 5.4 + Math.sin(t) * 3.4, z0 + 12 - Math.cos(t) * 4];
      shapes.face([at(a, x + 27), at(a, x + 13), at(b, x + 13), at(b, x + 27)], glass);
    }
    this.porch(x, z - 9, 18, 9, 5.4, AMBER);
    this.palms([left - 2, z0 + 1.8], [x + 12, z0 + 1.8], 7, 7.6, 1.5);
    this.palms([x - 12, z0 + 1.8], [right + 2, z0 + 1.8], 7, 7.6, 1.5);
    this.trees([left - 6, z - 9], [x + 14, z + 0.5], 12, 2.7, 1.5);
    this.trees([x - 14, z + 0.5], [right + 6, z - 9], 12, 2.7, 1.5);
    for (const dx of [44, 29, 11.4, -11.4, -21, -40.5]) this.cypress(x + dx, z0 + 2.2, 6.4, 1.5);

    // Beside the lake on both sides, behind its shores: a covered bridge, shops and two screens.
    this.bridge([x + 80, back + 1.8], [x + 62, back + 1.8], 4.6, AMBER);
    this.casino(lake.x + 107, lake.x + 75, 428, 12, 8.4, "#6f6a78", CYAN, "stripes", VIOLET);
    this.bridge([x - 60, back + 1.8], [x - 80, back + 1.8], 4.6, CYAN);
    this.shops(x - 74, x - 104, 429, 9, 6.6, "#c0a890", VIOLET);
    this.panel([[x - 64, 433], [x - 73, 433]], 4, 13.5, "screen", ["#ffffff", 0.95]);
    this.shops(x - 106, x - 150, back + 3.8, 8, 5.4, "#b9a48c", AMBER);
    this.palms([x - 85, back + 1.4], [x - 150, back + 1.4], 12, 7.6);
  }

  /** Whether something of the row stands on this ground already. */
  private taken(x0: number, x1: number, z0: number, z1: number): boolean {
    for (const { corners: c } of this.blocks.standing) {
      if (c[0][0] < x0 && c[1][0] < x0 && c[2][0] < x0 && c[3][0] < x0) continue;
      if (c[0][0] > x1 && c[1][0] > x1 && c[2][0] > x1 && c[3][0] > x1) continue;
      if (c[0][1] < z0 && c[1][1] < z0 && c[2][1] < z0 && c[3][1] < z0) continue;
      if (c[0][1] > z1 && c[1][1] > z1 && c[2][1] > z1 && c[3][1] > z1) continue;
      return true;
    }
    return false;
  }

  /** Plain towers of the city behind the row, dimmer and in more air. */
  private farTowers(tall: Stand): void {
    const { rnd, shapes } = this;
    const [ex, , ez] = RAIL_EYE;
    const lamp: Look = { color: new Color("#5a2a26"), glow: colorOf("#ff2a1c", 1.1), blink: 1 };
    const tones = ["#b9a68c", "#c8b79d", "#a79a8b", "#8f98a2", "#c0a78a", "#9aa3a0", "#b48f77"];
    const count = 40;
    for (let i = 0; i < count; i++) {
      const az = 47 - (94 * (i + rnd() * 0.7)) / count;
      if (FREE_SKY.some(([a, b]) => az > a && az < b)) continue;
      const slope = Math.tan((az * Math.PI) / 180);
      const far = 474 + rnd() * 44;
      const z = Math.min(far, 572 * Math.cos((az * Math.PI) / 180) - 16);
      const x = ex + (z - ez) * slope;
      const glassy = rnd() < 0.42;
      const wide = 9 + rnd() * 15;
      // Behind the ball the sky stays free, and behind the wheel only low towers stand.
      const most = az < -2 && az > -27.5 ? 30 : 64;
      const high = 22 + rnd() ** 1.6 * (most - 22);
      const haze = 0.4 + ((z - 440) / 80) * 0.24;
      const [hex, warm] = [tones[Math.floor(rnd() * tones.length)], rnd()];
      const glow: Light = warm < 0.72 ? ["#ffb872", 0.1 + rnd() * 0.22] : ["#9fb8ff", 0.16];
      const seen = z * Math.sin((az * Math.PI) / 180) * 0.35;
      const front = [[x + wide / 2, z - seen / 40], [x - wide / 2, z + seen / 40]] as const;
      if (this.taken(x - wide / 2 - 3, x + wide / 2 + 3, z - 4, z + 14)) continue;
      // The hotel of the tall tower stands there.
      if (Math.abs(x - tall.x - 7) < wide / 2 + 35 && z < tall.z + 24) continue;
      const body = this.paint(glassy ? "farGlass" : "far", hex, glow, { haze });
      const crown = this.paint("plain", hex, rnd() < 0.4 ? ["#ffd9a8", 0.7] : glow, { haze });
      this.stack(front, 10, [{ to: high - 2, paint: body }, { to: high, paint: crown, out: rnd() < 0.5 ? 0.4 : 0 }], { lid: "#8f8a82" });
      if (rnd() < 0.6) this.stack(this.along(front, 0.25, 0.75, -2), 5, [{ to: high + 2 + rnd() * 2.4, paint: crown }], { from: high });
      if (high < 46) continue;
      shapes.rod([x, STREET_Y + high, z + 4], [x, STREET_Y + high + 6.6, z + 4], 0.3, { color: new Color("#8f8a84") }, 0.16, 3);
      shapes.ball(x, STREET_Y + high + 6.8, z + 4, 0.55, lamp, 5, 4);
    }
  }
}
