import type { MotelWriter, Paint } from "./motel-writer.ts";

/** Letters of single strokes, for neon, for painted signs and for the numbers on the doors. */

/** Lines of points, x and y in turn, in a field 4 wide and 6 high. */
const STROKES: Readonly<Record<string, readonly (readonly number[])[]>> = {
  A: [[0, 0, 2, 6, 4, 0], [0.8, 2.3, 3.2, 2.3]],
  C: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1]],
  D: [[0, 0, 0, 6, 2.4, 6, 4, 4.4, 4, 1.6, 2.4, 0, 0, 0]],
  E: [[4, 6, 0, 6, 0, 0, 4, 0], [0, 3, 3.2, 3]],
  F: [[4, 6, 0, 6, 0, 0], [0, 3, 3.2, 3]],
  G: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1, 4, 2.6, 2.4, 2.6]],
  I: [[2, 0, 2, 6]],
  L: [[0, 6, 0, 0, 4, 0]],
  M: [[0, 0, 0, 6, 2, 2.2, 4, 6, 4, 0]],
  N: [[0, 0, 0, 6, 4, 0, 4, 6]],
  O: [[1.2, 0, 2.8, 0, 4, 1.4, 4, 4.6, 2.8, 6, 1.2, 6, 0, 4.6, 0, 1.4, 1.2, 0]],
  P: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3]],
  R: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3], [2, 3, 4, 0]],
  S: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 4, 1, 3, 3, 3, 4, 2, 4, 1, 3, 0, 1, 0, 0, 1]],
  T: [[0, 6, 4, 6], [2, 6, 2, 0]],
  V: [[0, 6, 2, 0, 4, 6]],
  Y: [[0, 6, 2, 3, 4, 6], [2, 3, 2, 0]],
  "0": [[1, 0, 3, 0, 4, 1, 4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0]],
  "1": [[1, 5, 2, 6, 2, 0]],
  "2": [[0, 5, 1, 6, 3, 6, 4, 5, 4, 4, 0, 0, 4, 0]],
  "3": [[0, 5, 1, 6, 3, 6, 4, 5, 4, 4, 3, 3, 1.6, 3], [3, 3, 4, 2, 4, 1, 3, 0, 1, 0, 0, 1]],
  "4": [[3, 0, 3, 6, 0, 2, 4, 2]],
  "5": [[4, 6, 0, 6, 0, 3.5, 3, 3.5, 4, 2.5, 4, 1, 3, 0, 1, 0, 0, 1]],
  "6": [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1, 4, 2.5, 3, 3.5, 0, 3.5]],
  "7": [[0, 6, 4, 6, 1.4, 0]],
  "8": [[1, 3, 0, 4, 0, 5, 1, 6, 3, 6, 4, 5, 4, 4, 3, 3, 1, 3, 0, 2, 0, 1, 1, 0, 3, 0, 4, 1, 4, 2, 3, 3]],
  "9": [[0, 1, 1, 0, 3, 0, 4, 1, 4, 5, 3, 6, 1, 6, 0, 5, 0, 3.6, 1, 2.6, 4, 2.6]],
};
/** Fields from one letter to the next. */
const ADVANCE = 5.6;

const strokesOf = (letter: string): readonly (readonly number[])[] => STROKES[letter] ?? [];

/** Metres that a word takes across. */
export const widthOf = (word: string, high: number): number => ((word.length - 1) * ADVANCE + 4) * (high / 6);

/** A word bent from glass tube, `r` thick. */
export function neonWord(w: MotelWriter, word: string, x: number, y: number, z: number, high: number, r: number, of: Paint, sides = 6): void {
  const s = high / 6;
  [...word].forEach((letter, i) => {
    for (const line of strokesOf(letter)) {
      const points: [number, number, number][] = [];
      for (let k = 0; k < line.length; k += 2) points.push([x + (i * ADVANCE + line[k]) * s, y + line[k + 1] * s, z]);
      w.tube(points, r, sides, of);
    }
  });
}

/** One letter cut from a plate: strokes `wide` metres wide that stand `thick` off the wall. */
export function plateLetter(w: MotelWriter, letter: string, x: number, y: number, z: number, high: number, wide: number, thick: number, of: Paint): void {
  const s = high / 6;
  const h = wide / 2;
  for (const line of strokesOf(letter))
    for (let k = 0; k + 3 < line.length; k += 2) {
      const [ax, ay, bx, by] = [x + line[k] * s, y + line[k + 1] * s, x + line[k + 2] * s, y + line[k + 3] * s];
      const long = Math.hypot(bx - ax, by - ay);
      const [dx, dy] = [((bx - ax) / long) * h, ((by - ay) / long) * h];
      // Each stroke runs half its width past its ends, so that the corners close. Every second one stands a hair higher.
      const out = z + thick + (k % 4 ? 0.002 : 0);
      const p = (end: 0 | 1, side: 1 | -1, depth: number): [number, number, number] => [
        (end ? bx + dx : ax - dx) - dy * side,
        (end ? by + dy : ay - dy) + dx * side,
        depth,
      ];
      w.face(p(0, -1, out), p(1, -1, out), p(1, 1, out), p(0, 1, out), of);
      for (const [e, f] of [[p(0, -1, out), p(1, -1, out)], [p(1, -1, out), p(1, 1, out)], [p(1, 1, out), p(0, 1, out)], [p(0, 1, out), p(0, -1, out)]] as const)
        w.face([e[0], e[1], z], [f[0], f[1], z], f, e, of);
    }
}

/* Small painted signs share one picture that the page draws at its start. */

/** Words of the picture, one in each field. The first ones are the numbers of the rooms. */
const ROOMS = [1, 2].flatMap((floor) => Array.from({ length: 16 }, (_, k) => `${floor}${String(k + 1).padStart(2, "0")}`));
export const LABELS: readonly string[] = [...ROOMS, "ICE", "SODA", "OFFICE", "POOL", "NO DIVING", "5 FT", "8 FT", "LINENS"];
export const LABEL_FIELDS = { across: 8, down: 5, wide: 128, high: 64 } as const;

/** Draws all labels, white on black. */
export function labelPicture(): OffscreenCanvas | HTMLCanvasElement {
  const { across, down, wide, high } = LABEL_FIELDS;
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [across * wide, down * high];
  const pen = canvas.getContext("2d") as CanvasRenderingContext2D;
  pen.fillStyle = "#000";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.strokeStyle = "#fff";
  pen.lineCap = pen.lineJoin = "round";
  LABELS.forEach((word, n) => {
    const size = Math.min(36, (wide - 22) / (widthOf(word, 6) / 6));
    const s = size / 6;
    const x0 = (n % across) * wide + (wide - widthOf(word, size)) / 2;
    const y0 = Math.floor(n / across) * high + (high + size) / 2;
    pen.lineWidth = Math.max(3, size * 0.16);
    [...word].forEach((letter, i) => {
      for (const line of strokesOf(letter)) {
        pen.beginPath();
        for (let k = 0; k < line.length; k += 2) pen.lineTo(x0 + (i * ADVANCE + line[k]) * s, y0 - line[k + 1] * s);
        pen.stroke();
      }
    });
  });
  return canvas;
}

/** A plate with one of the labels, `wide` metres across and half as high. */
export function label(w: MotelWriter, word: string, x: number, y: number, z: number, wide: number, of: Paint): void {
  const n = LABELS.indexOf(word);
  if (n < 0) throw new Error(`No label says ${word}`);
  const { across, down } = LABEL_FIELDS;
  const [i, k] = [n % across, Math.floor(n / across)];
  const [u0, u1, v0, v1] = [i / across, (i + 1) / across, (k + 1) / down, k / down];
  const h = wide / 2;
  w.quad([x, y, z, x + wide, y, z, x + wide, y + h, z, x, y + h, z], [0, 0, 1], of, [u0, v0, u1, v0, u1, v1, u0, v1]);
}
