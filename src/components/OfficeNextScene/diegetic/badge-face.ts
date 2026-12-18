import { faGlobe } from "@fortawesome/free-solid-svg-icons";
import type { IconDefinition } from "@fortawesome/free-brands-svg-icons";
import { CanvasTexture, Color, LinearSRGBColorSpace, SRGBColorSpace } from "three";
import { CARD_LINE, CARD_PHOTO_SRC, CARD_QR_CAPTION, CARD_QR_SRC } from "@site/src/lib/contact-actions";
import {
  BOOKING,
  CARD_NAME,
  CARD_ROLE,
  EMAIL,
  PERSONAL_PROFILES,
  PHONE,
  WEBSITE,
  WORK_PROFILES,
} from "@site/src/data/card-contact";
import { COLOR, FONT } from "./primitives";

/**
 * The badge faces, drawn in millimetres on a canvas from the /card data, so the badge always
 * matches /card. The 3D buttons (badge-buttons in lanyard-badge.tsx) sit on the blank bands.
 */

export const BADGE_MM = { width: 86, height: 130, radius: 3 } as const;
const PX_PER_MM = 16;
/** Photo centre and radius (mm). The baked clip reaches about 15 mm down the card; the photo starts below it. */
const PHOTO = { y: 29.6, r: 9.4 } as const;

type Rect = { x: number; y: number; w: number; h: number };

/** Every press target on the front, top-left origin, in millimetres. */
export const FRONT = {
  phone: { x: 7, y: 62, w: 72, h: 10 },
  email: { x: 7, y: 74, w: 72, h: 10 },
  save: { x: 7, y: 87, w: 72, h: 7 },
  book: { x: 7, y: 95.6, w: 72, h: 7 },
  share: { x: 7, y: 104.2, w: 35.2, h: 6.6 },
  qr: { x: 43.8, y: 104.2, w: 35.2, h: 6.6 },
  work: [0, 1, 2].map((i) => ({ x: 7 + i * 7.6, y: 117, w: 6, h: 6 })),
  personal: [0, 1].map((i) => ({ x: 70.8 + i * 5.6, y: 117.8, w: 4.4, h: 4.4 })),
} as const;

export const BACK = {
  back: { x: 13, y: 104, w: 60, h: 7 },
} as const;

/** Centre of a rect on the face, in metres, origin at the face centre, +Y up. */
export function faceCenter(r: Rect): [number, number] {
  return [(r.x + r.w / 2 - BADGE_MM.width / 2) / 1000, (BADGE_MM.height / 2 - (r.y + r.h / 2)) / 1000];
}

export const WORK_LINKS = [
  ...WORK_PROFILES.map((p) => ({ key: `profile-${p.label}`, label: p.label, href: p.href, icon: p.icon })),
  { key: `profile-${WEBSITE.label}`, label: WEBSITE.display, href: WEBSITE.href, icon: faGlobe },
];
export const PERSONAL_LINKS = PERSONAL_PROFILES.map((p) => ({
  key: `profile-${p.label}`,
  label: p.label,
  href: p.href,
  icon: p.icon,
}));

const SANS = "OfficeNextInter";
const SERIF = "OfficeNextBesley";

/**
 * Linear light on the printed card, calibrated to the Cycles Contact renders' card background:
 * warm off-white by day (about sRGB 227, 224, 220), dim cool blue-grey by night (123, 133, 143).
 */
const PRINT_LIGHT = {
  day: [0.83, 0.8, 0.77],
  night: [0.215, 0.251, 0.296],
} as const;

const work = new Color();

/** Linear RGB multiplier for the printed card at a given nightMix (0 = day, 1 = night). */
export function printLight(nightMix: number, out = new Color()): Color {
  const t = Math.min(1, Math.max(0, nightMix));
  return out.setRGB(
    PRINT_LIGHT.day[0] + (PRINT_LIGHT.night[0] - PRINT_LIGHT.day[0]) * t,
    PRINT_LIGHT.day[1] + (PRINT_LIGHT.night[1] - PRINT_LIGHT.day[1]) * t,
    PRINT_LIGHT.day[2] + (PRINT_LIGHT.night[2] - PRINT_LIGHT.day[2]) * t,
    LinearSRGBColorSpace,
  );
}

/** A source sRGB colour as it reads on screen under the card's print light. */
export function litPrint(hex: string, nightMix: number): string {
  work.set(hex).multiply(printLight(nightMix));
  return `#${work.getHexString()}`;
}

let fontsReady: Promise<void> | null = null;

export function loadFonts(): Promise<void> {
  fontsReady ??= Promise.all(
    [
      new FontFace(SANS, `url(${FONT.regular})`, { weight: "400" }),
      new FontFace(SANS, `url(${FONT.semibold})`, { weight: "600" }),
      new FontFace(SERIF, `url(${FONT.serif})`, { weight: "700" }),
    ].map(async (face) => {
      document.fonts.add(await face.load());
    }),
  ).then(() => undefined);
  return fontsReady;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });
}

function canvas(): { el: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const el = document.createElement("canvas");
  el.width = BADGE_MM.width * PX_PER_MM;
  el.height = BADGE_MM.height * PX_PER_MM;
  const ctx = el.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  ctx.scale(PX_PER_MM, PX_PER_MM);
  return { el, ctx };
}

function card(ctx: CanvasRenderingContext2D): void {
  const g = ctx.createLinearGradient(0, 0, BADGE_MM.width, BADGE_MM.height);
  g.addColorStop(0, "#f7f8f7");
  g.addColorStop(1, "#f5f6f5");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(0, 0, BADGE_MM.width, BADGE_MM.height, BADGE_MM.radius);
  ctx.fill();
  // The punched slot the lanyard clip goes through.
  ctx.fillStyle = "#d6d9d7";
  ctx.beginPath();
  ctx.roundRect(BADGE_MM.width / 2 - 7.5, 6.5, 15, 3.6, 1.8);
  ctx.fill();
}

function centred(ctx: CanvasRenderingContext2D, text: string, y: number, font: string, color: string): void {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.fillText(text, BADGE_MM.width / 2, y);
  ctx.textAlign = "left";
}

/** Draws a 20-unit stroke icon (src/components/Icons) into a box. */
function strokeIcon(ctx: CanvasRenderingContext2D, paths: readonly string[], x: number, y: number, size: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 20, size / 20);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const d of paths) ctx.stroke(new Path2D(d));
  ctx.restore();
}

const PHONE_ICON = [
  "M7 3.5H5a1.5 1.5 0 0 0-1.5 1.6c.5 6 5.4 10.9 11.4 11.4a1.5 1.5 0 0 0 1.6-1.5v-2l-3.4-1.4-1.6 1.6a8.4 8.4 0 0 1-4.2-4.2l1.6-1.6z",
];
const MAIL_ICON = ["M4.5 4.5h11a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 14V6a1.5 1.5 0 0 1 1.5-1.5z", "M3.5 5.5l6.5 5.25 6.5-5.25"];

function brandIcon(ctx: CanvasRenderingContext2D, icon: IconDefinition, cx: number, cy: number, size: number, color: string): void {
  const [w, h, , , path] = icon.icon;
  const scale = size / Math.max(w, h);
  ctx.save();
  ctx.translate(cx - (w * scale) / 2, cy - (h * scale) / 2);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  for (const d of Array.isArray(path) ? path : [path]) ctx.fill(new Path2D(d));
  ctx.restore();
}

function contactRow(ctx: CanvasRenderingContext2D, r: Rect, label: string, value: string, icon: readonly string[]): void {
  ctx.fillStyle = "#fbfcfb";
  ctx.strokeStyle = COLOR.line;
  ctx.lineWidth = 0.2;
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, 1.8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#d8ece0";
  ctx.beginPath();
  ctx.roundRect(r.x + 2, r.y + 2.2, 5.6, 5.6, 1.2);
  ctx.fill();
  strokeIcon(ctx, icon, r.x + 2.6, r.y + 2.8, 4.4, COLOR.forestInk);
  ctx.font = `400 2.5px ${SANS}`;
  ctx.fillStyle = COLOR.muted;
  ctx.fillText(label, r.x + 10, r.y + 4.1);
  ctx.font = `600 3.3px ${SANS}`;
  ctx.fillStyle = COLOR.ink;
  ctx.fillText(value, r.x + 10, r.y + 8);
}

type ButtonKind = "solid" | "outline" | "quiet";

/** A printed button, matching the /card actions: forest solid, green outline, quiet rule. */
function printedButton(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  label: string,
  kind: ButtonKind,
  fontSize: number,
): void {
  const radius = 1.5;
  ctx.save();
  ctx.font = `600 ${fontSize}px ${SANS}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (kind === "solid") {
    ctx.fillStyle = COLOR.forest;
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, radius);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
  } else if (kind === "outline") {
    ctx.strokeStyle = COLOR.forestInk;
    ctx.lineWidth = 0.45;
    ctx.beginPath();
    ctx.roundRect(r.x + 0.225, r.y + 0.225, r.w - 0.45, r.h - 0.45, radius - 0.15);
    ctx.stroke();
    ctx.fillStyle = COLOR.forestInk;
  } else {
    ctx.fillStyle = "#fbfcfb";
    ctx.strokeStyle = COLOR.line;
    ctx.lineWidth = 0.2;
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, radius);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLOR.ink;
  }
  ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2 - fontSize * 0.03);
  ctx.restore();
}

function texture(el: HTMLCanvasElement): CanvasTexture {
  const t = new CanvasTexture(el);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export async function drawBadgeFaces(shareLabel: string): Promise<{ front: CanvasTexture; back: CanvasTexture }> {
  const [front, back] = await Promise.all([drawBadgeFront(shareLabel), drawBadgeBack()]);
  return { front, back };
}

/** The front (contact) face; the baked badge in the overview uses it alone, so it needs no QR image. */
export async function drawBadgeFront(shareLabel: string): Promise<CanvasTexture> {
  const [, photo] = await Promise.all([loadFonts(), loadImage(CARD_PHOTO_SRC)]);

  const f = canvas();
  card(f.ctx);
  const c = f.ctx;
  c.fillStyle = "#ffffff";
  c.beginPath();
  c.arc(BADGE_MM.width / 2, PHOTO.y, PHOTO.r + 0.8, 0, Math.PI * 2);
  c.fill();
  c.save();
  c.beginPath();
  c.arc(BADGE_MM.width / 2, PHOTO.y, PHOTO.r, 0, Math.PI * 2);
  c.clip();
  c.drawImage(photo, BADGE_MM.width / 2 - PHOTO.r, PHOTO.y - PHOTO.r, PHOTO.r * 2, PHOTO.r * 2);
  c.restore();
  centred(c, CARD_NAME, 46, `700 7.2px ${SERIF}`, COLOR.ink);
  centred(c, CARD_ROLE, 52.2, `400 3.5px ${SANS}`, "#3c4042");
  centred(c, CARD_LINE, 57.4, `400 2.9px ${SANS}`, "#6e7274");
  contactRow(c, FRONT.phone, PHONE.label, PHONE.display, PHONE_ICON);
  contactRow(c, FRONT.email, EMAIL.label, EMAIL.display, MAIL_ICON);
  c.strokeStyle = COLOR.line;
  c.lineWidth = 0.2;
  c.beginPath();
  c.moveTo(7, 114.4);
  c.lineTo(79, 114.4);
  c.stroke();
  WORK_LINKS.forEach((link, i) => {
    const r = FRONT.work[i];
    if (!r) return;
    c.strokeStyle = COLOR.forest;
    c.lineWidth = 0.35;
    c.beginPath();
    c.roundRect(r.x, r.y, r.w, r.h, 1.1);
    c.stroke();
    brandIcon(c, link.icon, r.x + r.w / 2, r.y + r.h / 2, 3.4, COLOR.forestInk);
  });
  PERSONAL_LINKS.forEach((link, i) => {
    const r = FRONT.personal[i];
    if (!r) return;
    c.strokeStyle = "#8a9093";
    c.lineWidth = 0.3;
    c.beginPath();
    c.arc(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, 0, Math.PI * 2);
    c.stroke();
    brandIcon(c, link.icon, r.x + r.w / 2, r.y + r.h / 2, 2.4, COLOR.muted);
  });
  printedButton(c, FRONT.save, "Save contact", "solid", 3.1);
  printedButton(c, FRONT.book, BOOKING.label, "outline", 3.1);
  printedButton(c, FRONT.share, shareLabel, "quiet", 3);
  printedButton(c, FRONT.qr, "QR code", "quiet", 3);
  return texture(f.el);
}

async function drawBadgeBack(): Promise<CanvasTexture> {
  const [, qr] = await Promise.all([loadFonts(), loadImage(CARD_QR_SRC)]);
  const b = canvas();
  card(b.ctx);
  const k = b.ctx;
  k.fillStyle = "#ffffff";
  k.strokeStyle = COLOR.line;
  k.lineWidth = 0.25;
  k.beginPath();
  k.roundRect(13, 20, 60, 60, 2.4);
  k.fill();
  k.stroke();
  k.drawImage(qr, 16, 23, 54, 54);
  centred(k, CARD_NAME, 92, `700 5.4px ${SERIF}`, COLOR.ink);
  centred(k, CARD_QR_CAPTION, 98.2, `400 3.1px ${SANS}`, COLOR.muted);
  printedButton(k, BACK.back, "Back to contact details", "quiet", 3);
  return texture(b.el);
}

export const STRAP_GREEN = "#2e8555";
/** Ribbon texture: the strap is 21 mm wide and about 345 mm long (layout.py and the rope joints). */
export const STRAP_TEX = { width: 4096, height: 256 } as const;

export function createStrapCanvas(): HTMLCanvasElement {
  const el = document.createElement("canvas");
  el.width = STRAP_TEX.width;
  el.height = STRAP_TEX.height;
  const ctx = el.getContext("2d");
  if (ctx) {
    ctx.fillStyle = STRAP_GREEN;
    ctx.fillRect(0, 0, el.width, el.height);
  }
  return el;
}

let liveStrap: HTMLCanvasElement | null = null;
let liveStrapLabel: Promise<void> | null = null;

/** The live ribbon's canvas, shared so the baked strap and the live rig draw the same label. */
export function liveStrapCanvas(): HTMLCanvasElement {
  if (!liveStrap) {
    liveStrap = createStrapCanvas();
    liveStrapLabel = drawStrapLabel(liveStrap).catch(() => undefined);
  }
  return liveStrap;
}

/** Resolves once the shared ribbon canvas carries its label. */
export function liveStrapReady(): Promise<void> {
  liveStrapCanvas();
  return liveStrapLabel ?? Promise.resolve();
}

/**
 * The live ribbon's label redrawn for the baked `DYN_lanyard` UVs (u across, left to right; v from
 * the hook, flipY false), so the overview strap matches the live one at the swap. The live canvas
 * runs u from the badge end, with its bottom row on the viewer's right.
 */
export function bakedStrapCanvas(live: HTMLCanvasElement): HTMLCanvasElement {
  const el = document.createElement("canvas");
  el.width = live.height;
  el.height = live.width;
  const ctx = el.getContext("2d");
  if (!ctx) return el;
  // column = live row; row = live length measured from the hook end.
  ctx.setTransform(0, -1, 1, 0, 0, el.height);
  ctx.drawImage(live, 0, 0);
  return el;
}

function spacedWidth(ctx: CanvasRenderingContext2D, glyphs: readonly string[], spacing: number): number {
  return glyphs.reduce((sum, g) => sum + ctx.measureText(g).width, 0) + spacing * Math.max(0, glyphs.length - 1);
}

/** Writes MR. KANNAH along the strap, repeated every ~28 mm; the Contact view frames u = 0.075..0.158. */
export async function drawStrapLabel(el: HTMLCanvasElement): Promise<void> {
  await loadFonts();
  const ctx = el.getContext("2d");
  if (!ctx || !el.width || !el.height) return;
  const W = el.width;
  const H = el.height;
  const glyphs = [..."MR. KANNAH"];
  ctx.save();
  ctx.fillStyle = STRAP_GREEN;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  // Target text length as a share of the ribbon length (~345 mm): 0.066 is about 23 mm.
  const target = W * 0.066;
  let size = W * 0.012;
  let spacing = size * 0.085;
  ctx.font = `600 ${size}px ${SANS}`;
  for (let i = 0; i < 3; i++) {
    spacing = size * 0.085;
    const measured = spacedWidth(ctx, glyphs, spacing);
    if (measured <= 0) break;
    size *= target / measured;
    ctx.font = `600 ${size}px ${SANS}`;
  }
  spacing = size * 0.085;
  const textWidth = spacedWidth(ctx, glyphs, spacing);
  const dotR = size * 0.15;
  const gap = size * 0.7;
  const period = textWidth + 2 * gap + 2 * dotR;
  const centre0 = W * 0.114;
  const y = H / 2 - size * 0.03;
  const first = centre0 - Math.ceil(centre0 / period) * period;
  for (let cx = first; cx <= W + period; cx += period) {
    if (cx < -textWidth || cx > W + textWidth) continue;
    let x = cx - textWidth / 2;
    for (const g of glyphs) {
      ctx.fillText(g, x, y);
      x += ctx.measureText(g).width + spacing;
    }
    const dotX = cx + textWidth / 2 + gap + dotR;
    ctx.beginPath();
    ctx.arc(dotX, H / 2, dotR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
