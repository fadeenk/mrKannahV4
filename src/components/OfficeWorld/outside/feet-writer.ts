import { Color } from "three";
import type { Paint } from "./facade-writer.ts";
import { STREET_Y } from "./layout.ts";
import { colorOf, plainColor, PROUD, RowWriter, type Spot, type Zone } from "./row-writer.ts";
import type { Look } from "./shape-writer.ts";
import { SIGNS, type SignName, type StyleName } from "./towers-styles.ts";

export type Light = readonly [hex: string, power: number];

const TRUNK: Look = { color: new Color("#8a7355"), wash: 0.9 };
const LEAF: Look = { color: new Color("#5f7a34"), wash: 0.8 };
const HEDGE: Look = { color: new Color("#3d5a2a"), wash: 0.5 };
const POST: Look = { color: new Color("#d9d3c6"), wash: 0.7 };
const MACHINE: Look = { color: new Color("#a7a49c") };
export const STONE = "#d9ceb8";

/** What stands at the feet of the row: casinos, shops, decks for cars, porches, signs, screens, palms and a bridge. */
export class FeetWriter extends RowWriter {
  /** `light` is what lamps at its foot throw on a wall, or the light of a sign or a line. */
  protected paint(style: StyleName, hex: string, light?: Light, more: Partial<Paint> = {}): Paint {
    return { style, color: plainColor(hex), flood: light && colorOf(...light), seed: this.rnd(), ...more };
  }

  /** Two places on a front, `t0` and `t1` of the way along it and `off` metres before it. */
  protected along([[ax, az], [bx, bz]]: readonly [Spot, Spot], t0: number, t1: number, off = 0): [Spot, Spot] {
    const long = Math.hypot(bx - ax, bz - az);
    const [nx, nz] = [(-(bz - az) / long) * off, ((bx - ax) / long) * off];
    const at = (t: number): Spot => [ax + (bx - ax) * t + nx, az + (bz - az) * t + nz];
    return [at(t0), at(t1)];
  }

  /** A flat box whose face is a sign of neon, a screen or a lit board. It runs from the viewer's left to the right. */
  protected panel([[ax, az], [bx, bz]]: readonly [Spot, Spot], y0: number, y1: number, shows: SignName | "screen" | "plain", light: Light, board = "#1d1c22", deep = 1): void {
    const { blocks } = this;
    const long = Math.hypot(bx - ax, bz - az);
    const [nx, nz] = [-(bz - az) / long, (bx - ax) / long];
    const [low, top, high] = [STREET_Y + y0, STREET_Y + y1, y1 - y0];
    const sign = SIGNS.indexOf(shows as SignName);
    const paint: Paint = this.paint(sign >= 0 ? "sign" : (shows as StyleName), board, light);
    if (sign >= 0) paint.seed = (sign + 0.5) / SIGNS.length;
    paint.hangs = true;
    const wide = long / high;
    const cells = sign >= 0 ? [-wide, -1, wide, -1, wide, 1, -wide, 1] : [0, 0, wide, 0, wide, 1, 0, 1];
    blocks.quad([ax, low, az, bx, low, bz, bx, top, bz, ax, top, az], [nx, 0, nz], paint, cells, sign >= 0 ? [wide, 0, wide, 0, wide, 0, wide, 0] : undefined);
    const side: Paint = { ...this.paint("roof", board === "#1d1c22" ? "#4a4744" : board), hangs: true };
    const [cx, cz, dx, dz] = [ax - nx * deep, az - nz * deep, bx - nx * deep, bz - nz * deep];
    const flat = [0, 0, 1, 0, 1, 1, 0, 1];
    blocks.quad([cx, low, cz, ax, low, az, ax, top, az, cx, top, cz], [-nz, 0, nx], side, flat);
    blocks.quad([bx, low, bz, dx, low, dz, dx, top, dz, bx, top, bz], [nz, 0, -nx], side, flat);
    blocks.quad([dx, top, dz, cx, top, cz, ax, top, az, bx, top, bz], [0, 1, 0], side, flat);
  }

  /** A flat box straight to the viewer. `x0` is its left edge as the viewer sees it, so it is the greater one. */
  protected box(x0: number, x1: number, z: number, deep: number, zones: readonly Zone[], lid = "#8b857b", from = 0): void {
    this.stack([[x0, z], [x1, z]], deep, zones, { lid, from });
  }

  /** Boxes, pipes and a hut on a flat roof. */
  protected machines(x0: number, x1: number, z0: number, z1: number, y: number, count: number): void {
    const { rnd, shapes } = this;
    for (let i = 0; i < count; i++) {
      const [w, d, h] = [1 + rnd() * 1.8, 1 + rnd() * 1.4, 0.7 + rnd() * 0.9];
      const x = Math.min(x0, x1) + w + rnd() * (Math.abs(x1 - x0) - 2 * w);
      const z = z0 + d + rnd() * Math.max(0.1, z1 - z0 - 2 * d);
      shapes.box([x - w, x + w], [STREET_Y + y, STREET_Y + y + h], [z - d, z + d], MACHINE);
    }
  }

  /** A palm as the row has them in lines: a slim trunk with a lamp at its foot, and drooping fronds. */
  protected palm(x: number, z: number, high: number, from = 0): void {
    const { rnd, shapes } = this;
    const y = STREET_Y + from;
    const [tx, tz] = [x + (rnd() - 0.5) * 0.7, z + (rnd() - 0.5) * 0.7];
    shapes.rod([x, y, z], [tx, y + high, tz], 0.24, TRUNK, 0.17, 3);
    const turn = rnd() * 6;
    const long = high * 0.26 + 0.6;
    const fronds = 7;
    for (let i = 0; i < fronds; i++) {
      const a = turn + (i / fronds) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const [w, up] = [long * 0.2, long * (0.24 + rnd() * 0.2)];
      const [mx, mz] = [tx + c * long * 0.55, tz + s * long * 0.55];
      const root = [tx, y + high, tz] as const;
      const left = [mx - s * w, y + high + up, mz + c * w] as const;
      const right = [mx + s * w, y + high + up, mz - c * w] as const;
      const tip = [tx + c * long, y + high - long * 0.28, tz + s * long] as const;
      for (const f of [[root, left, right], [left, tip, right], [root, right, left], [left, right, tip]]) shapes.face(f, LEAF);
    }
  }

  /** `count` things in a line. The first few differ, and the rest repeat them. */
  private rowOf(count: number, place: (i: number) => Spot, draw: (x: number, z: number) => void): void {
    const kinds: { x: number; z: number; again: (x: number, z: number) => void }[] = [];
    for (let i = 0; i < count; i++) {
      const [x, z] = place(i);
      const kind = kinds[(i * 3) % 5];
      if (i < 5) kinds.push({ x, z, again: this.shapes.stamp(() => draw(x, z)) });
      else kind.again(x - kind.x, z - kind.z);
    }
  }

  protected palms([ax, az]: Spot, [bx, bz]: Spot, count: number, high = 7.4, from = 0): void {
    const { rnd } = this;
    this.rowOf(
      count,
      (i) => [ax + ((bx - ax) * i) / (count - 1) + (rnd() - 0.5), az + ((bz - az) * i) / (count - 1) + (rnd() - 0.5)],
      (x, z) => this.palm(x, z, high * (0.88 + rnd() * 0.24), from),
    );
  }

  /** Round trees close together. */
  protected trees([ax, az]: Spot, [bx, bz]: Spot, count: number, r: number, from = 0): void {
    const { rnd, shapes } = this;
    this.rowOf(
      count,
      (i) => [ax + ((bx - ax) * (i + 0.5)) / count + (rnd() - 0.5) * r, az + ((bz - az) * (i + 0.5)) / count + (rnd() - 0.5) * r],
      (x, z) => {
        const size = r * (0.7 + rnd() * 0.5);
        shapes.ball(x, STREET_Y + from + size * 0.9, z, size, HEDGE, 7, 4);
      },
    );
  }

  /** Slim dark cones of cypress. */
  protected cypress(x: number, z: number, high: number, from = 0): void {
    this.shapes.rod([x, STREET_Y + from, z], [x, STREET_Y + from + high, z], high * 0.13, HEDGE, 0.08, 6);
  }

  /** A roof on columns before a door: lit from below, with a line of light round its edge. */
  protected porch(x: number, z: number, wide: number, deep: number, high: number, edge: Light, thick = 1.3): void {
    const { blocks, shapes } = this;
    const [x0, x1] = [x + wide / 2, x - wide / 2];
    this.box(x0, x1, z, deep, [{ to: high + thick, paint: this.paint("neon", "#4b4640", edge) }], "#a49b8b", high);
    const y = STREET_Y + high;
    blocks.quad([x0, y, z + deep, x1, y, z + deep, x1, y, z, x0, y, z], [0, -1, 0], this.paint("bulbs", "#8d8371", ["#ffd9a0", 2.2]), [0, 0, wide / 1.4, 0, wide / 1.4, deep / 1.4, 0, deep / 1.4]);
    const columns = Math.max(2, Math.round(wide / 5));
    for (let i = 0; i < columns; i++) {
      const cx = x0 - 0.8 - ((wide - 1.6) * i) / (columns - 1);
      shapes.rod([cx, STREET_Y, z + 0.8], [cx, y, z + 0.8], 0.42, POST, 0.42, 6);
    }
    this.pavement(x0 + 2, x1 - 2, z - 7, z + deep, ["#ffc98a", 1.3]);
  }

  /** Paved ground with lamps on it, a hand high over the grounds of the row. */
  protected pavement(x0: number, x1: number, z0: number, z1: number, light: Light, high = 0.45): void {
    const y = STREET_Y + high;
    const [a, b] = [Math.max(x0, x1), Math.min(x0, x1)];
    this.blocks.quad([b, y, z1, a, y, z1, a, y, z0, b, y, z0], [0, 1, 0], this.paint("ground", "#a39884", light), [b, z1, a, z1, a, z0, b, z0]);
  }

  /** An upright sign tower: a shaft with a picture on it and an invented sign on top. */
  protected pylon(x: number, z: number, wide: number, high: number, shows: SignName, light: Light, shaft: string): void {
    const [l, r] = [x + wide / 2, x - wide / 2];
    const head = Math.min(wide * 0.9, high * 0.42);
    this.box(l - wide * 0.14, r + wide * 0.14, z + PROUD, 1.6, [{ to: high - head, paint: this.paint("plain", shaft, ["#ffd2a0", 0.5]) }]);
    this.panel([[l, z], [r, z]], high - head, high, shows, light, "#1d1c22", 3.6);
    this.panel([[l - wide * 0.07, z], [r + wide * 0.07, z]], high * 0.2, high - head - 0.7, "screen", ["#ffffff", 0.85], "#1d1c22", 2);
  }

  /** A deck for cars: open floors with white lamps, and a stair tower at one end. */
  protected decks(x0: number, x1: number, z: number, deep: number, floors: number): void {
    const high = floors * 1.7 + 0.5;
    this.box(x0, x1, z, deep, [{ to: high, paint: this.paint("decks", "#c9c2b4") }], "#7d7a75");
    this.box(x1 + 3.4, x1 + 0.2, z - PROUD, 4.8, [{ to: high + 2.2, paint: this.paint("lobby", "#b9ad97", ["#fff0d8", 0.4]) }], "#7d7a75");
    this.machines(x0, x1, z + 2, z + deep, high, 2);
  }

  /** A long low house of doors and shop windows under a line of neon. */
  protected shops(x0: number, x1: number, z: number, deep: number, high: number, hex: string, line: Light): void {
    this.box(x0, x1, z, deep, [
      { to: high * 0.66, paint: this.paint("shops", hex, ["#ffdcb0", 0.35]) },
      { to: high * 0.8, paint: this.paint("plain", hex, [line[0], line[1] * 0.3]), out: 0.9 },
      { to: high, paint: this.paint("neon", "#38343a", line), out: 0.9 },
    ]);
    this.machines(x0, x1, z + 2, z + deep, high, Math.round(Math.abs(x0 - x1) / 9));
  }

  /** A casino: a lit front with a marquee over its doors, blind walls, and a roof full of machines. */
  protected casino(x0: number, x1: number, z: number, deep: number, high: number, hex: string, line: Light, sign: SignName, signLight: Light): void {
    const middle = (x0 + x1) / 2;
    const wide = x0 - x1;
    this.box(x0, x1, z, deep, [
      { to: 4.4, paint: this.paint("lobby", hex, ["#ffcf94", 0.5]) },
      { to: high - 1.3, paint: this.paint("plain", hex, ["#ffb676", 0.42]) },
      { to: high, paint: this.paint("neon", "#3b3532", line), out: 1 },
    ]);
    const half = Math.min(wide * 0.24, 9);
    // The head over the doors: running lamps round a sign.
    this.box(middle + half, middle - half, z - 5, 6, [
      { to: 5.6, paint: this.paint("bulbs", "#5a4632", ["#ffca70", 2.3]) },
      { to: high + 0.6, paint: this.paint("plain", "#5c2f38", ["#ff9d5c", 0.8]) },
    ], "#6d665c", 4);
    this.panel([[middle + half * 0.94, z - 5 - PROUD], [middle - half * 0.94, z - 5 - PROUD]], 5.9, Math.max(high + 0.4, 5.9 + half * 0.62), sign, signLight);
    this.porch(middle, z - 5, half * 2, 5, 3.9, line, 0.1);
    this.machines(x0, x1, z + 3, z + deep, high, Math.round(wide / 7));
  }

  /** A covered bridge for people over a street, with a stair house at each end. */
  protected bridge([ax, az]: Spot, [bx, bz]: Spot, y: number, line: Light): void {
    const { shapes } = this;
    this.stack([[ax, az], [bx, bz]], 2.6, [
      { to: y + 0.8, paint: this.paint("neon", "#cfc6b4", line) },
      { to: y + 2.5, paint: this.paint("lobby", "#cfc6b4", ["#ffe2b8", 0.5]) },
      { to: y + 3.1, paint: this.paint("plain", "#a35a42", ["#ffe2b8", 0.6]), out: 0.5 },
    ], { from: y, lid: "#a35a42" });
    const steps = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 11) - 1);
    for (let i = 1; i <= steps; i++) {
      const t = i / (steps + 1);
      const [x, z] = [ax + (bx - ax) * t, az + (bz - az) * t + 1.3];
      shapes.rod([x, STREET_Y, z], [x, STREET_Y + y, z], 0.6, POST, 0.6, 6);
    }
    for (const [x, z] of [[ax, az], [bx, bz]] as const)
      this.box(x + 1.9, x - 1.9, z - 1, 4.6, [
        { to: y + 3.6, paint: this.paint("lobby", STONE, ["#ffd9a8", 0.6]) },
        { to: y + 4.4, paint: this.paint("plain", "#a35a42", ["#ffd9a8", 0.6]), out: 0.5 },
      ], "#a35a42");
  }
}
