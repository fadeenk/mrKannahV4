import type { CaseStudyEntry } from "@site/src/components/CaseStudy/registry";
import { BOLD, DISPLAY, INK, loadFonts, loadPicture, printed, stack, type Block } from "./print";
import type { Faces } from "./card-art";

/** Inside of the cover and the first page, millimetres. */
export const COVER_MM = { width: 266, height: 316 } as const;
export const PAGE_MM = { width: 242, height: 300 } as const;
const PX_PER_MM = 4;

/** As in /office: American Growth Insurance's wide lockup is a picture made from the case study's SVG. */
function logoOf(study: CaseStudyEntry): string {
  return study.slug === "american-growth-insurance" ? "/office/clients/agi-logo.png" : study.logo.src;
}

/** `front` is the inside of the open cover, `back` the page beside it. */
export async function binderPages(study: CaseStudyEntry): Promise<Faces> {
  const [logo] = await Promise.all([loadPicture(logoOf(study)), loadFonts()]);
  const front = printed(COVER_MM.width, COVER_MM.height, PX_PER_MM, (ctx) => {
    const { width, height } = COVER_MM;
    ctx.fillStyle = INK.binderPaper;
    ctx.fillRect(0, 0, width, height);
    const logoWidth = study.logo.wide ? 196 : 92;
    const logoHeight = (logoWidth * study.logo.height) / study.logo.width;
    ctx.drawImage(logo, (width - logoWidth) / 2, 36, logoWidth, logoHeight);
    const blocks: Block[] = [
      { text: study.engagement, size: 8.6, font: BOLD, color: INK.forestInk, centred: true, gap: 9 },
      { text: study.headline, size: 17, font: DISPLAY, centred: true, lineHeight: 1.18, gap: 15 },
      { text: study.numeral, size: 27, font: DISPLAY, color: INK.forestInk, centred: true, lineHeight: 1.1, gap: 4 },
      { text: study.numeralLabel, size: 10.4, color: INK.muted, centred: true },
    ];
    stack(ctx, blocks, { x: 22, y: 36 + logoHeight + 26, width: width - 44 });
  });
  const back = printed(PAGE_MM.width, PAGE_MM.height, PX_PER_MM, (ctx) => {
    const { width, height } = PAGE_MM;
    ctx.fillStyle = INK.binderPaper;
    ctx.fillRect(0, 0, width, height);
    // Punched holes on the side of the rings.
    ctx.fillStyle = "#cfd2cd";
    for (const y of [0.3, 0.7]) {
      ctx.beginPath();
      ctx.arc(9, height * y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    stack(
      ctx,
      [
        { text: "Case study", size: 8.6, font: BOLD, color: INK.forestInk, gap: 7 },
        { text: study.outcome, size: 15, lineHeight: 1.42 },
      ],
      { x: 24, y: 30, width: width - 44 },
    );
  });
  return { front, back };
}
