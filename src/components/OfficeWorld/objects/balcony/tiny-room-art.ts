import { CanvasTexture, SRGBColorSpace } from "three";
import type { Region } from "./tiny-shapes.ts";

/** Draws what hangs and lies in the room behind the tiny door: one sheet for all of it. */

const SHEET = 1024;
/** Pixels of the sheet: x, y, width, height. */
const AREAS = {
  wall: [0, 0, 512, 440],
  floor: [0, 512, 440, 508],
  portrait: [524, 6, 236, 296],
  plan: [772, 6, 246, 176],
  pegs: [772, 194, 246, 120],
  boards: [524, 330, 494, 108],
  wood: [524, 452, 494, 200],
  clock: [452, 668, 150, 150],
  rug: [616, 668, 390, 330],
} as const satisfies Record<string, readonly [number, number, number, number]>;
type Area = keyof typeof AREAS;

export const PICTURES = Object.fromEntries(
  Object.entries(AREAS).map(([name, area]) => [name, area.map((v) => v / SHEET)]),
) as unknown as Record<Area, Region>;

type Ctx = CanvasRenderingContext2D;

/** The same numbers on every visit. */
function numbers(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function disc(c: Ctx, x: number, y: number, r: number, color: string): void {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

function box(c: Ctx, x: number, y: number, w: number, h: number, r: number, color: string): void {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}

function wall(c: Ctx, w: number, h: number): void {
  c.fillStyle = "#ecd7a6";
  c.fillRect(0, 0, w, h);
  const step = 32;
  c.fillStyle = "#e2c98f";
  for (let x = 0; x < w; x += step) c.fillRect(x + step / 2 - 5, 0, 10, h);
  for (let row = 0; row * step * 0.9 < h + step; row++)
    for (let col = 0; col <= w / step; col++) {
      const x = (col + (row % 2) / 2) * step;
      const y = row * step * 0.9 + 12;
      if ((row + col) % 2) {
        // A small gear.
        c.fillStyle = "#c98a4b";
        for (let t = 0; t < 8; t++) {
          c.save();
          c.translate(x, y);
          c.rotate((t / 8) * Math.PI * 2);
          c.fillRect(-1.5, -7.2, 3, 4);
          c.restore();
        }
        disc(c, x, y, 5, "#c98a4b");
        disc(c, x, y, 2, "#ecd7a6");
      } else {
        // A sprig with two leaves.
        c.strokeStyle = c.fillStyle = "#6f9a7c";
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(x, y + 7);
        c.quadraticCurveTo(x + 1, y, x, y - 6);
        c.stroke();
        for (const side of [-1, 1]) {
          c.beginPath();
          c.ellipse(x + side * 4, y - 1 - side, 4.2, 1.9, side * -0.7, 0, Math.PI * 2);
          c.fill();
        }
        disc(c, x, y - 7, 2.1, "#c0573a");
      }
    }
}

function grain(c: Ctx, w: number, h: number, seed: number, dark: string): void {
  const next = numbers(seed);
  c.save();
  c.strokeStyle = dark;
  for (let i = 0; i < h / 2.4; i++) {
    c.globalAlpha = 0.05 + next() * 0.2;
    c.lineWidth = 0.6 + next() * 1.6;
    const y = next() * h;
    const bend = (next() - 0.5) * 10;
    c.beginPath();
    c.moveTo(0, y);
    c.bezierCurveTo(w * 0.3, y + bend, w * 0.6, y - bend, w, y + bend * 0.4);
    c.stroke();
  }
  c.restore();
}

function wood(c: Ctx, w: number, h: number): void {
  c.fillStyle = "#b98350";
  c.fillRect(0, 0, w, h);
  grain(c, w, h, 41, "#5d3418");
}

function floor(c: Ctx, w: number, h: number): void {
  const next = numbers(7);
  const wide = w / 9;
  for (let i = 0; i < 9; i++) {
    c.save();
    c.beginPath();
    c.rect(i * wide, 0, wide, h);
    c.clip();
    const light = 34 + next() * 9;
    c.fillStyle = `hsl(${24 + next() * 5}, 44%, ${light}%)`;
    c.fillRect(i * wide, 0, wide, h);
    c.translate(i * wide + wide, 0);
    c.rotate(Math.PI / 2);
    grain(c, h, wide, 100 + i, "#2a1508");
    c.restore();
    c.fillStyle = "rgba(25, 12, 5, 0.75)";
    c.fillRect(i * wide - 0.8, 0, 1.6, h);
    const joint = h * (0.15 + next() * 0.7);
    c.fillRect(i * wide, joint, wide, 1.5);
    for (const y of [joint - 5, joint + 6]) for (const x of [0.25, 0.75]) disc(c, (i + x) * wide, y, 1.1, "rgba(20, 12, 8, 0.8)");
  }
  // Below the bench it is never swept.
  const shade = c.createLinearGradient(w * 0.72, 0, w * 0.86, 0);
  shade.addColorStop(0, "rgba(15, 8, 4, 0)");
  shade.addColorStop(1, "rgba(15, 8, 4, 0.45)");
  c.fillStyle = shade;
  c.fillRect(w * 0.72, h * 0.42, w * 0.28, h * 0.55);
}

function rug(c: Ctx, w: number, h: number): void {
  c.fillStyle = "#8f2f22";
  c.fillRect(0, 0, w, h);
  const bands = ["#e8d3a4", "#8f2f22", "#1f6f60", "#e8d3a4", "#a5402c", "#8f2f22"];
  bands.forEach((color, i) => {
    const inset = 12 + i * 15;
    c.fillStyle = color;
    c.fillRect(inset, inset, w - inset * 2, h - inset * 2);
  });
  c.save();
  c.translate(w / 2, h / 2);
  c.fillStyle = "#e8d3a4";
  c.rotate(Math.PI / 4);
  c.fillRect(-34, -34, 68, 68);
  c.fillStyle = "#1f6f60";
  c.fillRect(-24, -24, 48, 48);
  c.fillStyle = "#e0a24a";
  c.fillRect(-11, -11, 22, 22);
  c.restore();
  c.fillStyle = "#e8d3a4";
  for (let i = 0; i < 9; i++) for (const y of [50, h - 58]) c.fillRect(104 + i * 21, y, 9, 9);
  // The weave.
  c.globalAlpha = 0.16;
  c.fillStyle = "#1c0b06";
  for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1.6);
  for (let x = 0; x < w; x += 4) c.fillRect(x, 0, 1, h);
  c.globalAlpha = 1;
}

/** The big robot of the bookshelf, as a painting of an elder. */
function portrait(c: Ctx, w: number, h: number): void {
  const back = c.createRadialGradient(w * 0.45, h * 0.35, 10, w / 2, h / 2, h * 0.7);
  back.addColorStop(0, "#6c8a78");
  back.addColorStop(1, "#1d3a33");
  c.fillStyle = back;
  c.fillRect(0, 0, w, h);
  const x = w / 2;
  box(c, x - 74, 206, 148, 130, 40, "#e6e0d2");
  box(c, x - 40, 236, 80, 70, 10, "#cdb489");
  box(c, x - 17, 182, 34, 34, 6, "#23282a");
  for (const side of [-1, 1]) disc(c, x + side * 78, 126, 17, "#25a286");
  box(c, x - 76, 72, 152, 116, 38, "#f1ece0");
  box(c, x - 60, 88, 120, 78, 28, "#121719");
  for (const side of [-1, 1]) {
    disc(c, x + side * 27, 122, 15, "#4fe3c1");
    disc(c, x + side * 27 - 4, 117, 4, "#dffcf4");
    // White brows of age.
    c.strokeStyle = "#f7f3ea";
    c.lineWidth = 6;
    c.beginPath();
    c.arc(x + side * 27, 126, 25, -Math.PI / 2 - 0.65, -Math.PI / 2 + 0.65);
    c.stroke();
  }
  // A brass monocle on a chain.
  c.strokeStyle = "#d9a441";
  c.lineWidth = 5;
  c.beginPath();
  c.arc(x + 27, 122, 21, 0, Math.PI * 2);
  c.stroke();
  c.lineWidth = 2.5;
  c.beginPath();
  c.moveTo(x + 46, 132);
  c.quadraticCurveTo(x + 86, 190, x + 48, 224);
  c.stroke();
  c.fillStyle = "#b8482f";
  c.beginPath();
  c.moveTo(x, 214);
  c.lineTo(x - 36, 198);
  c.lineTo(x - 36, 232);
  c.lineTo(x + 36, 198);
  c.lineTo(x + 36, 232);
  c.closePath();
  c.fill();
  disc(c, x, 215, 8, "#8d3220");
  c.strokeStyle = "#8b9296";
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(x, 72);
  c.lineTo(x + 8, 34);
  c.stroke();
  disc(c, x + 9, 30, 10, "#4fe3c1");
}

/** A drawing of the visitor's drone, seen from above. */
function plan(c: Ctx, w: number, h: number): void {
  c.fillStyle = "#24548a";
  c.fillRect(0, 0, w, h);
  c.strokeStyle = "rgba(225, 240, 255, 0.22)";
  c.lineWidth = 1;
  for (let x = 12; x < w; x += 14) c.strokeRect(x, 0, 0.01, h);
  for (let y = 12; y < h; y += 14) c.strokeRect(0, y, w, 0.01);
  c.strokeStyle = "#eef6ff";
  c.lineWidth = 3;
  const [x, y] = [w * 0.42, h * 0.5];
  c.beginPath();
  c.roundRect(x - 19, y - 28, 38, 56, 14);
  c.stroke();
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    c.beginPath();
    c.moveTo(x + sx * 16, y + sy * 18);
    c.lineTo(x + sx * 44, y + sy * 36);
    c.stroke();
    c.beginPath();
    c.arc(x + sx * 48, y + sy * 39, 25, 0, Math.PI * 2);
    c.stroke();
    disc(c, x + sx * 48, y + sy * 39, 4, "#eef6ff");
  }
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x - 73, h - 12);
  c.lineTo(x + 73, h - 12);
  for (const side of [-1, 1]) {
    c.moveTo(x + side * 73, h - 18);
    c.lineTo(x + side * 73, h - 6);
  }
  c.stroke();
  for (const [i, long] of [44, 56, 38, 50, 30].entries()) c.strokeRect(w - 66, 26 + i * 13, long, 0.01);
  c.strokeRect(w - 70, h - 52, 60, 40);
}

function pegs(c: Ctx, w: number, h: number): void {
  c.fillStyle = "#c9a474";
  c.fillRect(0, 0, w, h);
  grain(c, w, h, 77, "#7b4f27");
  for (let y = 9; y < h; y += 14) for (let x = 9; x < w; x += 14) disc(c, x, y, 2, "#4a2f18");
}

/** The painted boards at the foot of the walls. */
function boards(c: Ctx, w: number, h: number): void {
  const wide = w / 17;
  for (let i = 0; i < 17; i++) {
    const g = c.createLinearGradient(i * wide, 0, (i + 1) * wide, 0);
    g.addColorStop(0, "#15493f");
    g.addColorStop(0.12, "#2f7d6b");
    g.addColorStop(0.85, "#2a7363");
    g.addColorStop(1, "#103a32");
    c.fillStyle = g;
    c.fillRect(i * wide, 0, wide + 1, h);
  }
}

function clock(c: Ctx, w: number, h: number): void {
  const [x, y] = [w / 2, h / 2];
  c.fillStyle = "#f3ead3";
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    disc(c, x + Math.sin(a) * 56, y - Math.cos(a) * 56, i % 3 ? 3.4 : 6, "#2a2320");
  }
  c.strokeStyle = "#2a2320";
  c.lineCap = "round";
  for (const [angle, long, wide] of [[-1.05, 32, 8], [0.95, 47, 5]] as const) {
    c.lineWidth = wide;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.sin(angle) * long, y - Math.cos(angle) * long);
    c.stroke();
  }
  disc(c, x, y, 6, "#b8482f");
}

const DRAWN: Record<Area, (c: Ctx, w: number, h: number) => void> = { wall, floor, portrait, plan, pegs, boards, wood, clock, rug };

export function roomPictures(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SHEET;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("This browser gives no 2D canvas.");
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, SHEET, SHEET);
  for (const [name, [x, y, w, h]] of Object.entries(AREAS) as [Area, (typeof AREAS)[Area]][]) {
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.translate(x, y);
    DRAWN[name](c, w, h);
    c.restore();
  }
  const sheet = new CanvasTexture(canvas);
  sheet.colorSpace = SRGBColorSpace;
  sheet.anisotropy = 8;
  return sheet;
}
