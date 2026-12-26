import { CanvasTexture, SRGBColorSpace } from "three";

/**
 * Draws the printed faces of the desk's cards, pages and badge. /office draws the same faces with parts of
 * React Three Fiber, which must stay out of this page, so the sizes and colours are repeated here.
 */

export const INK = {
  forest: "#2e8555",
  forestInk: "#29784c",
  ink: "#1a1a1a",
  muted: "#5a6164",
  paper: "#fbfaf7",
  binderPaper: "#f6f6f3",
  line: "#d9dcd9",
} as const;

export const SANS = "WorldInter";
export const SERIF = "WorldBesley";

let fonts: Promise<void> | null = null;

/** A face that fails to load leaves the browser's own font in its place. */
export function loadFonts(): Promise<void> {
  fonts ??= Promise.all(
    (
      [
        [SANS, "inter-latin-400", "400"],
        [SANS, "inter-latin-600", "600"],
        [SERIF, "besley-latin-700", "700"],
      ] as const
    ).map(async ([family, file, weight]) => {
      const face = new FontFace(family, `url(/office/fonts/${file}.woff)`, { weight });
      document.fonts.add(await face.load());
    }),
  ).then(
    () => undefined,
    (error: unknown) => console.warn("[office-next] a font of the desk's cards did not load.", error),
  );
  return fonts;
}

export function loadPicture(src: string): Promise<HTMLImageElement> {
  const picture = new Image();
  picture.src = src;
  return picture.decode().then(() => picture);
}

type Draw = (ctx: CanvasRenderingContext2D) => void;

export function canvasOf(width: number, height: number, scale: number, draw: Draw): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser gives no 2D canvas.");
  ctx.scale(scale, scale);
  draw(ctx);
  return canvas;
}

export function printTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

/** A printed face, `width` by `height` millimetres, drawn in millimetres from its top left corner. */
export function printed(width: number, height: number, pxPerMm: number, draw: Draw): CanvasTexture {
  return printTexture(canvasOf(width, height, pxPerMm, draw));
}

export type Block = {
  text: string;
  size: number;
  /** CSS weight and family, such as `600 ${SANS}`. */
  font?: { weight: number; family: string };
  color?: string;
  /** Space under the block. */
  gap?: number;
  lineHeight?: number;
  centred?: boolean;
};

const REGULAR = { weight: 400, family: SANS };
export const BOLD = { weight: 600, family: SANS };
export const DISPLAY = { weight: 700, family: SERIF };

export function setFont(ctx: CanvasRenderingContext2D, size: number, font: { weight: number; family: string } = REGULAR): void {
  ctx.font = `${font.weight} ${size}px ${font.family}, system-ui, sans-serif`;
}

/** The lines that `text` takes in the current font. */
export function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.trim().split(/\s+/)) {
      const longer = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(longer).width > width) {
        lines.push(line);
        line = word;
      } else line = longer;
    }
    lines.push(line);
  }
  return lines;
}

type Box = { x: number; y: number; width: number };

/** Lays the blocks out from the top down and returns where the last one ends. `draw` false only measures. */
export function stack(ctx: CanvasRenderingContext2D, blocks: readonly Block[], box: Box, scale = 1, draw = true): number {
  let y = box.y;
  ctx.textBaseline = "alphabetic";
  for (const block of blocks) {
    const size = block.size * scale;
    const lineHeight = size * (block.lineHeight ?? 1.32);
    setFont(ctx, size, block.font);
    ctx.fillStyle = block.color ?? INK.ink;
    ctx.textAlign = block.centred ? "center" : "left";
    const x = block.centred ? box.x + box.width / 2 : box.x;
    for (const line of wrap(ctx, block.text, box.width)) {
      // Inter and Besley both rise about 0.97 em over a 1.21 em line.
      if (draw) ctx.fillText(line, x, y + (lineHeight - size * 1.21) / 2 + size * 0.97);
      y += lineHeight;
    }
    y += (block.gap ?? block.size * 0.7) * scale;
  }
  ctx.textAlign = "left";
  return y;
}

/** The largest scale, at most `most`, at which the blocks end above `bottom`. */
export function fit(
  ctx: CanvasRenderingContext2D,
  blocks: readonly Block[],
  box: Box,
  bottom: number,
  most = 1.6,
): number {
  let scale = most;
  while (scale > 0.5 && stack(ctx, blocks, box, scale, false) > bottom) scale -= 0.04;
  return scale;
}

export function fillRound(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** A round photo with a thin rim. */
export function roundPhoto(ctx: CanvasRenderingContext2D, photo: HTMLImageElement, x: number, y: number, r: number, rim: string): void {
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  cover(ctx, photo, x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

/** Fills a box with a picture and cuts off what does not fit, like CSS `object-fit: cover`. */
export function cover(ctx: CanvasRenderingContext2D, picture: HTMLImageElement, x: number, y: number, w: number, h: number): void {
  const { naturalWidth: pw, naturalHeight: ph } = picture;
  const scale = Math.max(w / pw, h / ph);
  const [sw, sh] = [w / scale, h / scale];
  ctx.drawImage(picture, (pw - sw) / 2, (ph - sh) / 2, sw, sh, x, y, w, h);
}
