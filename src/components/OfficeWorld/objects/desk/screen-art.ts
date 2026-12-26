import {
  ABOUT_CHAPTERS,
  MONITOR_APPS,
  getTrackStats,
  yearsBuildingSoftware,
  type MonitorAppId,
  type MonitorAppItem,
} from "@site/src/data/office";
import { BOLD, SANS, SERIF, canvasOf, cover, fillRound, loadFonts, loadPicture, setFont, stack, wrap } from "./print";

/**
 * The page on the desk display, drawn with the layout of src/components/OfficeScene/diegetic/display-os.tsx and
 * its stylesheet, in the same 920 x 517.5 pixels. At rest the display shows a screenshot of that page.
 */
const PAGE = { width: 920, height: 517.5 } as const;
const PIXELS = 1600;

type Theme = Record<
  | "from" | "to" | "bar" | "edge" | "text" | "brand" | "quiet" | "card" | "cardEdge" | "dock" | "window" | "title"
  | "on" | "body" | "tag" | "tagText" | "outline" | "outlineText",
  string
>;

const DAY: Theme = {
  from: "#f3f6f4", to: "#e7efea", bar: "rgba(255,255,255,0.82)", edge: "rgba(26,33,30,0.1)", text: "#1a211e",
  brand: "#2e8555", quiet: "#46504b", card: "rgba(255,255,255,0.78)", cardEdge: "rgba(26,33,30,0.09)",
  dock: "rgba(255,255,255,0.65)", window: "#ffffff", title: "#f5f6f5", on: "#ffffff", body: "#4b5550",
  tag: "rgba(46,133,85,0.11)", tagText: "#21643f", outline: "rgba(46,133,85,0.35)", outlineText: "#2e8555",
};
const NIGHT: Theme = {
  from: "#0d1419", to: "#111d20", bar: "rgba(12,18,22,0.88)", edge: "rgba(255,255,255,0.1)", text: "#e6f2ee",
  brand: "#25c2a0", quiet: "#9cb6af", card: "rgba(21,32,36,0.85)", cardEdge: "rgba(37,194,160,0.18)",
  dock: "rgba(15,24,28,0.78)", window: "#141e23", title: "#10181d", on: "#081813", body: "#adc2bc",
  tag: "rgba(37,194,160,0.15)", tagText: "#5eead4", outline: "rgba(37,194,160,0.4)", outlineText: "#5eead4",
};

/** The window that an app opens in, and the place of its recording there. */
const WINDOW = { x: 186, y: 90.5, w: 722, h: 417 } as const;
const BODY = { x: WINDOW.x + 15, y: WINDOW.y + 43, w: WINDOW.w - 30 } as const;
const MEDIA = { x: BODY.x, y: BODY.y, w: ((BODY.w - 12) * 1.25) / 2.25, h: (((BODY.w - 12) * 1.25) / 2.25) * (10 / 16) } as const;

/** Those boxes as shares of the page, from its top left corner: x, y, width, height. */
const share = (b: { x: number; y: number; w: number; h: number }) =>
  [b.x / PAGE.width, b.y / PAGE.height, b.w / PAGE.width, b.h / PAGE.height] as const;
export const WINDOW_SHARE = share(WINDOW);
export const MEDIA_SHARE = share(MEDIA);
export const MEDIA_ASPECT = MEDIA.w / MEDIA.h;

export function appOf(id: string): MonitorAppItem {
  return MONITOR_APPS.find((app) => app.id === (id as MonitorAppId)) ?? MONITOR_APPS[0];
}

type Ctx = CanvasRenderingContext2D;

function panel(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, edge: string): void {
  ctx.fillStyle = fill;
  fillRound(ctx, x, y, w, h, r);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, r - 0.5);
  ctx.stroke();
}

function line(ctx: Ctx, text: string, x: number, y: number, size: number, color: string, weight = 600, family: string = SANS): number {
  setFont(ctx, size, { weight, family });
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
  return ctx.measureText(text).width;
}

/** A button of the page. Returns where the next one starts. */
function button(ctx: Ctx, theme: Theme, text: string, x: number, y: number, solid: boolean): number {
  setFont(ctx, 11.5, BOLD);
  const w = ctx.measureText(text).width + 22;
  panel(ctx, x, y, w, 27, 7, solid ? theme.brand : "rgba(0,0,0,0)", solid ? theme.brand : theme.outline);
  line(ctx, text, x + 11, y + 14, 11.5, solid ? theme.on : theme.outlineText);
  return x + w + 7;
}

function desktop(ctx: Ctx, theme: Theme, app: MonitorAppItem): void {
  const ground = ctx.createLinearGradient(0, 0, PAGE.width * 0.5, PAGE.height);
  ground.addColorStop(0, theme.from);
  ground.addColorStop(1, theme.to);
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, PAGE.width, PAGE.height);

  ctx.fillStyle = theme.bar;
  ctx.fillRect(0, 0, PAGE.width, 28);
  ctx.fillStyle = theme.edge;
  ctx.fillRect(0, 27, PAGE.width, 1);
  ctx.fillStyle = theme.brand;
  fillRound(ctx, 12, 10, 8, 8, 4);
  let x = 30 + line(ctx, "Mr. Kannah OS", 30, 14.5, 11, theme.text) + 10;
  x += line(ctx, "·", x, 14.5, 11, theme.text) + 10;
  line(ctx, app.label, x, 14.5, 11, theme.text);

  const stats = getTrackStats(yearsBuildingSoftware(new Date()));
  const step = (PAGE.width - 24 + 8) / stats.length;
  stats.forEach(({ value, label }, i) => {
    const left = 12 + i * step;
    panel(ctx, left, 36, step - 8, 44, 8, theme.card, theme.cardEdge);
    line(ctx, value, left + 10, 51.5, 16, theme.brand, 700, SERIF);
    line(ctx, label, left + 10, 67.5, 10, theme.quiet);
  });

  panel(ctx, 12, WINDOW.y, 164, WINDOW.h, 10, theme.dock, theme.edge);
  MONITOR_APPS.forEach((item, i) => {
    const y = WINDOW.y + 7 + i * 32.4;
    const active = item.id === app.id;
    if (active) {
      ctx.fillStyle = theme.brand;
      fillRound(ctx, 19, y, 150, 28.4, 7);
    }
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = active ? theme.on : theme.text;
    fillRound(ctx, 28, y + 10.2, 8, 8, 2.5);
    ctx.globalAlpha = 1;
    line(ctx, item.shortLabel, 44, y + 14.7, 12, active ? theme.on : theme.text);
  });

  panel(ctx, WINDOW.x, WINDOW.y, WINDOW.w, WINDOW.h, 10, theme.window, theme.edge);
  ctx.fillStyle = theme.title;
  ctx.beginPath();
  ctx.roundRect(WINDOW.x + 1, WINDOW.y + 1, WINDOW.w - 2, 29, [9, 9, 0, 0]);
  ctx.fill();
  ctx.fillStyle = theme.edge;
  ctx.fillRect(WINDOW.x + 1, WINDOW.y + 30, WINDOW.w - 2, 1);
  ["#ff5f57", "#febc2e", "#28c840"].forEach((color, i) => {
    ctx.fillStyle = color;
    fillRound(ctx, WINDOW.x + 13 + i * 14, WINDOW.y + 11, 9, 9, 4.5);
  });
  ctx.textAlign = "center";
  line(ctx, app.label, WINDOW.x + WINDOW.w / 2, WINDOW.y + 16, 11.5, theme.text);
  ctx.textAlign = "left";
}

function about(ctx: Ctx, theme: Theme): void {
  const w = (BODY.w - 8) / 2;
  const h = 119;
  ABOUT_CHAPTERS.forEach((chapter, i) => {
    const x = BODY.x + (i % 2) * (w + 8);
    const y = BODY.y + Math.floor(i / 2) * (h + 8);
    panel(ctx, x, y, w, h, 8, theme.card, theme.edge);
    stack(
      ctx,
      [
        { text: chapter.when.toUpperCase(), size: 10, font: BOLD, color: theme.brand, gap: 2 },
        { text: chapter.title, size: 12.5, font: BOLD, color: theme.text, gap: 3 },
        { text: chapter.summary, size: 11, color: theme.body, lineHeight: 1.42 },
      ],
      { x: x + 11, y: y + 10, width: w - 22 },
    );
  });
  const y = BODY.y + 2 * h + 18;
  button(ctx, theme, "Book a 30-min call", button(ctx, theme, "Read full /about story →", BODY.x, y, true), y, false);
}

/** Pills in rows. Returns where the last row ends. */
function tags(ctx: Ctx, theme: Theme, texts: readonly string[], x: number, y: number, width: number): number {
  let left = x;
  let top = y;
  for (const text of texts) {
    setFont(ctx, 10, BOLD);
    const lines = wrap(ctx, text, width - 14);
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 14;
    if (left > x && left + w > x + width) {
      left = x;
      top += 22;
    }
    ctx.fillStyle = theme.tag;
    fillRound(ctx, left, top, w, 4 + lines.length * 13, 8.5);
    lines.forEach((l, i) => line(ctx, l, left + 7, top + 9 + i * 13, 10, theme.tagText));
    if (lines.length > 1) {
      left = x;
      top += lines.length * 13 + 9;
    } else left += w + 5;
  }
  return left > x ? top + 22 : top;
}

function project(ctx: Ctx, theme: Theme, app: MonitorAppItem, picture: HTMLImageElement | null): void {
  const { project: item } = app;
  if (!item) return;
  ctx.fillStyle = "#0d1316";
  fillRound(ctx, MEDIA.x, MEDIA.y, MEDIA.w, MEDIA.h, 8);
  if (picture) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(MEDIA.x, MEDIA.y, MEDIA.w, MEDIA.h, 8);
    ctx.clip();
    cover(ctx, picture, MEDIA.x, MEDIA.y, MEDIA.w, MEDIA.h);
    ctx.restore();
  }
  const x = MEDIA.x + MEDIA.w + 12;
  const width = BODY.x + BODY.w - x;
  const y = stack(ctx, [{ text: item.summary, size: 12, color: theme.body, lineHeight: 1.5, gap: 8 }], { x, y: BODY.y, width });
  const facts = item.facts.slice(0, 3).map((fact) => `${fact.label}: ${fact.value}`);
  const next = tags(ctx, theme, [...item.when, ...facts], x, y, width) + 6;
  button(ctx, theme, "All showcase", button(ctx, theme, "Open write-up →", x, next, true), next, false);
}

/** The month as a plain sheet: the scheduler itself is on the page beside the view. */
function calendar(ctx: Ctx, theme: Theme): void {
  const h = 330;
  panel(ctx, BODY.x, BODY.y, BODY.w, h, 8, theme.card, theme.edge);
  const now = new Date();
  const month = now.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  line(ctx, month, BODY.x + 24, BODY.y + 30, 17, theme.text, 700, SERIF);
  const cell = { w: (BODY.w - 48) / 7, h: 41 };
  const first = new Date(now.getFullYear(), now.getMonth(), 1).getDay();
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  ctx.textAlign = "center";
  ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach((day, i) =>
    line(ctx, day, BODY.x + 24 + (i + 0.5) * cell.w, BODY.y + 58, 10, theme.quiet),
  );
  for (let day = 1; day <= days; day++) {
    const at = first + day - 1;
    const x = BODY.x + 24 + ((at % 7) + 0.5) * cell.w;
    const y = BODY.y + 88 + Math.floor(at / 7) * cell.h;
    const today = day === now.getDate();
    if (today) {
      ctx.fillStyle = theme.brand;
      fillRound(ctx, x - 16, y - 16, 32, 32, 8);
    }
    line(ctx, String(day), x, y + 0.5, 13, today ? theme.on : theme.text);
  }
  ctx.textAlign = "left";
  line(ctx, "Live scheduler inside studio desktop", BODY.x, BODY.y + h + 21, 11, theme.quiet, 400);
}

/** The display with one app open. */
export async function drawScreen(app: MonitorAppItem, night: boolean): Promise<HTMLCanvasElement> {
  const poster = app.recording?.poster ?? app.youtubePoster;
  const [picture] = await Promise.all([
    poster ? loadPicture(poster).catch(() => null) : null,
    loadFonts(),
  ]);
  const theme = night ? NIGHT : DAY;
  return canvasOf(PAGE.width, PAGE.height, PIXELS / PAGE.width, (ctx) => {
    desktop(ctx, theme, app);
    if (app.id === "about") about(ctx, theme);
    else if (app.id === "calendar") calendar(ctx, theme);
    else project(ctx, theme, app, picture);
  });
}
