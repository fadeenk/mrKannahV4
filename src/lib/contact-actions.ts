import { CARD_NAME, CARD_ROLE } from "@site/src/data/card-contact";

/**
 * The /card copy and share target that other surfaces reuse: the /office-next lanyard badge
 * draws the same lines and shares the same link. The contact lines themselves live in
 * src/data/card-contact.ts.
 */

export const CARD_LINE = "I ship the work that keeps slipping.";
export const CARD_QR_CAPTION = "Scan to access contact info";
export const CARD_QR_SRC = "/img/qr.jpg";
export const CARD_PHOTO_SRC = "/img/fadee-card-480.webp";

export type ShareData = { url: string; title: string; text: string };

/** What ShareButton hands to the share sheet for /card. */
export function cardShareData(siteUrl: string): ShareData {
  return {
    url: `${siteUrl}/card/`,
    title: CARD_NAME,
    text: `${CARD_NAME}, ${CARD_ROLE}`,
  };
}
