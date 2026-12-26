import type { CanvasTexture } from "three";
import type { OfficeEngagement, PINNED_TESTIMONIALS } from "@site/src/data/office";
import {
  BOLD,
  DISPLAY,
  INK,
  fit,
  loadFonts,
  loadPicture,
  printed,
  roundPhoto,
  setFont,
  stack,
  type Block,
} from "./print";

type Testimonial = (typeof PINNED_TESTIMONIALS)[number];
/** The two sides of a card, and the tab on its top edge. */
export type Faces = { front: CanvasTexture; back: CanvasTexture; tab?: CanvasTexture };

/** Millimetres, as modelled in design/office/v2/build_office.py. */
const ENGAGEMENT_MM = { width: 100, height: 135 } as const;
export const TAB_MM = { width: 72, height: 22 } as const;
const PIN_MM = { width: 162, height: 108 } as const;
const PX_PER_MM = 8;

/** The proof line of an engagement card, as /office words it. */
function proofLine(offer: OfficeEngagement): string | null {
  return offer.proof ? `Proof: ${offer.proof.client} — ${offer.proof.note}` : null;
}

function sheet(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.fillStyle = INK.paper;
  ctx.fillRect(0, 0, width, height);
}

export async function engagementFaces(offer: OfficeEngagement): Promise<Faces> {
  await loadFonts();
  const { width, height } = ENGAGEMENT_MM;
  const front = printed(width, height, PX_PER_MM, (ctx) => {
    sheet(ctx, width, height);
    const box = { x: 8, y: 9, width: width - 16 };
    stack(
      ctx,
      [
        { text: "Ways to Work", size: 5.4, font: BOLD, color: INK.forestInk, gap: 2.4 },
        { text: offer.title, size: 10.2, font: DISPLAY, gap: 2.6, lineHeight: 1.12 },
        { text: offer.meta, size: 5.6, font: BOLD, color: INK.forestInk, gap: 3.2 },
        { text: offer.blurb, size: 7.2, lineHeight: 1.3 },
      ],
      box,
    );
  });
  const back = printed(width, height, PX_PER_MM, (ctx) => {
    sheet(ctx, width, height);
    const proof = proofLine(offer);
    const blocks: Block[] = [
      { text: offer.title, size: 5.6, font: BOLD, gap: 3 },
      { text: `You get: ${offer.get}`, size: 3.9, gap: 2.2 },
      { text: `You need: ${offer.need}`, size: 3.9, gap: 2.2 },
      { text: `${offer.extraLabel}: ${offer.extra}`, size: 3.9, gap: 2.2 },
    ];
    if (proof) blocks.push({ text: proof, size: 3.7, color: INK.forestInk, gap: 0 });
    const box = { x: 7, y: 9, width: width - 14 };
    stack(ctx, blocks, box, fit(ctx, blocks, box, height - 9));
  });
  if (!offer.highlight) return { front, back };
  const tab = printed(TAB_MM.width, TAB_MM.height, PX_PER_MM, (ctx) => {
    ctx.fillStyle = INK.forest;
    ctx.fillRect(0, 0, TAB_MM.width, TAB_MM.height);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    setFont(ctx, 8.4, BOLD);
    ctx.fillText("Start here", TAB_MM.width / 2, TAB_MM.height * 0.46);
  });
  return { front, back, tab };
}

export async function quoteFaces(person: Testimonial): Promise<Faces> {
  const [photo] = await Promise.all([loadPicture(person.img), loadFonts()]);
  const { width, height } = PIN_MM;
  /** The resting side has the layout of the print in world.glb, so the change to it does not show. */
  const front = printed(width, height, PX_PER_MM, (ctx) => {
    sheet(ctx, width, height);
    roundPhoto(ctx, photo, width * 0.1975, height * 0.5278, width * 0.1235, INK.line);
    const x = width * 0.3642;
    ctx.fillStyle = INK.forest;
    ctx.fillRect(x, height * 0.345, width * 0.111, height * 0.0139);
    ctx.textBaseline = "middle";
    ctx.fillStyle = INK.ink;
    let size = height * 0.114;
    do setFont(ctx, (size -= 0.3), DISPLAY);
    while (ctx.measureText(person.name).width > width * 0.574);
    ctx.fillText(person.name, x, height * 0.4815);
    ctx.fillStyle = INK.forestInk;
    setFont(ctx, height * 0.0722, BOLD);
    ctx.fillText(person.title, x, height * 0.6296);
  });
  const back = printed(width, height, PX_PER_MM, (ctx) => {
    sheet(ctx, width, height);
    ctx.fillStyle = INK.forest;
    ctx.fillRect(12, 12, 16, 1.2);
    const quote: Block[] = [{ text: `“${person.description.trim()}”`, size: 4.8 }];
    const box = { x: 12, y: 17, width: width - 24 };
    stack(ctx, quote, box, fit(ctx, quote, box, height - 24));
    stack(
      ctx,
      [
        { text: person.name, size: 6.4, font: DISPLAY, gap: 0.4, lineHeight: 1.15 },
        { text: person.title, size: 4.2, color: INK.muted },
      ],
      { x: 12, y: height - 21, width: width - 24 },
    );
  });
  return { front, back };
}
