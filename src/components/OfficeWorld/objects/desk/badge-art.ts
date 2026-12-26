import type { IconDefinition } from "@fortawesome/free-brands-svg-icons";
import { faGlobe } from "@fortawesome/free-solid-svg-icons";
import {
  BOOKING,
  CARD_NAME,
  CARD_ROLE,
  EMAIL,
  PERSONAL_PROFILES,
  PHONE,
  WORK_PROFILES,
  type ContactLine,
} from "@site/src/data/card-contact";
import { CARD_LINE, CARD_PHOTO_SRC, CARD_QR_CAPTION, CARD_QR_SRC } from "@site/src/lib/contact-actions";
import type { Faces } from "./card-art";
import { BOLD, DISPLAY, INK, fillRound, loadFonts, loadPicture, printed, roundPhoto, setFont } from "./print";

/** The badge with the layout of src/components/OfficeScene/diegetic/badge-face.ts, in its millimetres. */
export const BADGE_MM = { width: 86, height: 130, radius: 3 } as const;
const PX_PER_MM = 11;
const MIDDLE = BADGE_MM.width / 2;

const PHONE_ICON = [
  "M7 3.5H5a1.5 1.5 0 0 0-1.5 1.6c.5 6 5.4 10.9 11.4 11.4a1.5 1.5 0 0 0 1.6-1.5v-2l-3.4-1.4-1.6 1.6a8.4 8.4 0 0 1-4.2-4.2l1.6-1.6z",
];
const MAIL_ICON = [
  "M4.5 4.5h11a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 14V6a1.5 1.5 0 0 1 1.5-1.5z",
  "M3.5 5.5l6.5 5.25 6.5-5.25",
];

type Ctx = CanvasRenderingContext2D;

function card(ctx: Ctx): void {
  ctx.fillStyle = "#f6f7f6";
  fillRound(ctx, 0, 0, BADGE_MM.width, BADGE_MM.height, BADGE_MM.radius);
  // The slot that the clip goes through.
  ctx.fillStyle = "#d6d9d7";
  fillRound(ctx, MIDDLE - 7.5, 6.5, 15, 3.6, 1.8);
}

function centred(ctx: Ctx, text: string, y: number, size: number, font: typeof BOLD | undefined, color: string): void {
  setFont(ctx, size, font);
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, MIDDLE, y);
  ctx.textAlign = "left";
}

function contactRow(ctx: Ctx, y: number, { label, display }: ContactLine, icon: readonly string[]): void {
  ctx.fillStyle = "#fbfcfb";
  ctx.strokeStyle = INK.line;
  ctx.lineWidth = 0.2;
  ctx.beginPath();
  ctx.roundRect(7, y, 72, 10, 1.8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#d8ece0";
  fillRound(ctx, 9, y + 2.2, 5.6, 5.6, 1.2);
  ctx.save();
  ctx.translate(9.6, y + 2.8);
  ctx.scale(0.22, 0.22);
  ctx.strokeStyle = INK.forestInk;
  ctx.lineWidth = 2;
  ctx.lineCap = ctx.lineJoin = "round";
  for (const path of icon) ctx.stroke(new Path2D(path));
  ctx.restore();
  ctx.textBaseline = "alphabetic";
  setFont(ctx, 2.5);
  ctx.fillStyle = INK.muted;
  ctx.fillText(label, 17, y + 4.1);
  setFont(ctx, 3.3, BOLD);
  ctx.fillStyle = INK.ink;
  ctx.fillText(display, 17, y + 8);
}

function button(ctx: Ctx, x: number, y: number, w: number, h: number, label: string, look: "solid" | "outline" | "quiet"): void {
  ctx.fillStyle = look === "solid" ? INK.forest : look === "quiet" ? "#fbfcfb" : "#f6f7f6";
  ctx.strokeStyle = look === "quiet" ? INK.line : INK.forestInk;
  ctx.lineWidth = look === "outline" ? 0.45 : 0.2;
  ctx.beginPath();
  ctx.roundRect(x + 0.2, y + 0.2, w - 0.4, h - 0.4, 1.4);
  ctx.fill();
  if (look !== "solid") ctx.stroke();
  setFont(ctx, 3.05, BOLD);
  ctx.fillStyle = look === "solid" ? "#ffffff" : look === "outline" ? INK.forestInk : INK.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + w / 2, y + h / 2);
  ctx.textAlign = "left";
}

function brandIcon(ctx: Ctx, { icon }: IconDefinition, x: number, y: number, size: number, color: string): void {
  const [w, h, , , path] = icon;
  const scale = size / Math.max(w, h);
  ctx.save();
  ctx.translate(x - (w * scale) / 2, y - (h * scale) / 2);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  for (const d of Array.isArray(path) ? path : [path]) ctx.fill(new Path2D(d));
  ctx.restore();
}

function profiles(ctx: Ctx): void {
  ctx.fillStyle = INK.line;
  ctx.fillRect(7, 114.3, 72, 0.2);
  [...WORK_PROFILES.map((p) => p.icon), faGlobe].forEach((icon, i) => {
    ctx.strokeStyle = INK.forest;
    ctx.lineWidth = 0.35;
    ctx.beginPath();
    ctx.roundRect(7 + i * 7.6, 117, 6, 6, 1.1);
    ctx.stroke();
    brandIcon(ctx, icon, 10 + i * 7.6, 120, 3.4, INK.forestInk);
  });
  PERSONAL_PROFILES.forEach(({ icon }, i) => {
    ctx.strokeStyle = "#8a9093";
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    ctx.arc(73 + i * 5.6, 120, 2.2, 0, Math.PI * 2);
    ctx.stroke();
    brandIcon(ctx, icon, 73 + i * 5.6, 120, 2.4, INK.muted);
  });
}

/** `front` has the contact details, `back` the QR code. */
export async function badgeFaces(): Promise<Faces> {
  const [photo, qr] = await Promise.all([loadPicture(CARD_PHOTO_SRC), loadPicture(CARD_QR_SRC), loadFonts()]);
  const { width, height } = BADGE_MM;
  const front = printed(width, height, PX_PER_MM, (ctx) => {
    card(ctx);
    roundPhoto(ctx, photo, MIDDLE, 29.6, 9.4, "#ffffff");
    centred(ctx, CARD_NAME, 46, 7.2, DISPLAY, INK.ink);
    centred(ctx, CARD_ROLE, 52.2, 3.5, undefined, "#3c4042");
    centred(ctx, CARD_LINE, 57.4, 2.9, undefined, "#6e7274");
    contactRow(ctx, 62, PHONE, PHONE_ICON);
    contactRow(ctx, 74, EMAIL, MAIL_ICON);
    button(ctx, 7, 87, 72, 7, "Save contact", "solid");
    button(ctx, 7, 95.6, 72, 7, BOOKING.label, "outline");
    button(ctx, 7, 104.2, 35.2, 6.6, "Share", "quiet");
    button(ctx, 43.8, 104.2, 35.2, 6.6, "QR code", "quiet");
    profiles(ctx);
  });
  const back = printed(width, height, PX_PER_MM, (ctx) => {
    card(ctx);
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = INK.line;
    ctx.lineWidth = 0.25;
    ctx.beginPath();
    ctx.roundRect(10, 19, 66, 66, 2.4);
    ctx.fill();
    ctx.stroke();
    ctx.drawImage(qr, 12.5, 21.5, 61, 61);
    centred(ctx, CARD_NAME, 98, 5.6, DISPLAY, INK.ink);
    centred(ctx, CARD_QR_CAPTION, 105, 3.5, undefined, INK.muted);
  });
  return { front, back };
}
