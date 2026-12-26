import { CourtPlan } from "./court-plan.ts";

const built = new CourtPlan().build().built();
postMessage(built, { transfer: [...Object.values(built.drawn), built.solid].map(({ buffer }) => buffer as ArrayBuffer) });
