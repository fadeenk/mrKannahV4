import { CourtPlan } from "./court-plan.ts";

/** Runs beside the page: writes the whole court and hands it over, so that no frame of the page waits for it. */
const built = new CourtPlan().build().built();
postMessage(built, { transfer: [...Object.values(built.drawn), built.solid].map(({ buffer }) => buffer as ArrayBuffer) });
