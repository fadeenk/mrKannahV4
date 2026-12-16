import { faGlobe } from "@fortawesome/free-solid-svg-icons";
import type { IconDefinition } from "@fortawesome/free-brands-svg-icons";
import { CanvasTexture, SRGBColorSpace } from "three";
import { CARD_LINE, CARD_PHOTO_SRC, CARD_QR_CAPTION, CARD_QR_SRC } from "@site/src/lib/contact-actions";
import {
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

let fontsReady: Promise<void> | null = null;

function loadFonts(): Promise<void> {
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
  g.addColorStop(1, "#eceeed");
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

function texture(el: HTMLCanvasElement): CanvasTexture {
  const t = new CanvasTexture(el);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export async function drawBadgeFaces(): Promise<{ front: CanvasTexture; back: CanvasTexture }> {
  const [, photo, qr] = await Promise.all([loadFonts(), loadImage(CARD_PHOTO_SRC), loadImage(CARD_QR_SRC)]);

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

  return { front: texture(f.el), back: texture(b.el) };
}
