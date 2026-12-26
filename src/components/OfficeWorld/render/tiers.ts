import type { Backend } from "./renderer";
import type { Step, Steps } from "./steps.ts";

export type WorldQuality = {
  /** Specks of dust in the beams. */
  dust: number;
  /** Samples along each view ray for the lit air; 0 leaves the air out. */
  airSteps: number;
  /** Size of the air pass against the screen. */
  airScale: number;
  /** Edge of the headlight's shadow map; 0 leaves its shadows out. */
  shadowSize: number;
  /** Samples per pixel of the scene pass: 1 or 4. */
  samples: number;
  /** 1 smooths the edges of the finished picture and enlarges a smaller one with a filter that keeps them. */
  fine: number;
  /** Edge of the reflection capture. */
  reflectionSize: number;
  /** Share of the cars and the people in the streets, 0 to 1. */
  cars: number;
  /** Jets of the fountains. */
  jets: number;
};

export type TierName = "desktop" | "laptop" | "phone" | "weak";

export type Tier = Steps & { name: TierName; quality: WorldQuality };

/** What the browser tells about the device. */
export type Device = {
  /** The graphics chip as the browser names it, or "". */
  gpu: string;
  /** The main pointer is a finger. */
  touch: boolean;
  /** Gigabytes, rounded down by the browser; null in Safari and Firefox. */
  memory: number | null;
  cores: number;
};

type Plan = Steps & { quality: WorldQuality };

/** Every step the whole canvas, in fewer and fewer millions of pixels. */
const smaller = (...most: number[]): Step[] => most.map((m) => ({ share: 1, most: m, ease: 0 }));

export const PLANS: Record<TierName, Plan> = {
  desktop: {
    quality: { dust: 7_000, airSteps: 18, airScale: 0.5, shadowSize: 1024, samples: 4, fine: 1, reflectionSize: 256, cars: 1, jets: 240 },
    // The pixels of a 4K screen.
    canvas: 8.3,
    steps: [
      { share: 1, most: Infinity, ease: 0 },
      { share: 1, most: Infinity, ease: 1 },
      { share: 1, most: Infinity, ease: 2 },
      { share: 0.87, most: Infinity, ease: 2 },
      { share: 0.75, most: Infinity, ease: 2 },
      { share: 0.75, most: 1.9, ease: 2, rescue: true },
      { share: 0.75, most: 0.7, ease: 2, rescue: true },
    ],
    patience: 60,
  },
  laptop: {
    quality: { dust: 3_500, airSteps: 9, airScale: 0.4, shadowSize: 1024, samples: 4, fine: 1, reflectionSize: 128, cars: 0.875, jets: 240 },
    canvas: 4.2,
    steps: [
      { share: 1, most: 1.6, ease: 0 },
      { share: 1, most: 1.6, ease: 1 },
      { share: 1, most: 1.15, ease: 1 },
      { share: 1, most: 0.8, ease: 2, canvas: 2.1 },
      { share: 1, most: 0.5, ease: 2, canvas: 1 },
    ],
    patience: 120,
  },
  phone: {
    quality: { dust: 2_000, airSteps: 7, airScale: 0.35, shadowSize: 512, samples: 4, fine: 0, reflectionSize: 128, cars: 0.5, jets: 140 },
    canvas: Infinity,
    steps: smaller(1.1, 0.8, 0.55, 0.35),
    patience: 300,
  },
  weak: {
    quality: { dust: 700, airSteps: 5, airScale: 0.25, shadowSize: 512, samples: 1, fine: 0, reflectionSize: 64, cars: 0.4, jets: 80 },
    canvas: Infinity,
    steps: smaller(0.5, 0.36, 0.25),
    patience: 300,
  },
};
/** WebGL2 spends more of the processor on each frame, and its drivers are often older. */
const WEBGL_DESKTOP: Partial<WorldQuality> = { dust: 4_000, airSteps: 12, reflectionSize: 128 };

/** Draws on the processor instead of a graphics chip. */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;
/** Phone chips that are too small, or old, for all effects. */
const WEAK_PHONE =
  /adreno \(tm\) ([345]\d\d|6[01]\d|620)|mali-(4\d\d|t\d+|g3\d|g5[127]|g7[12])\b|powervr|videocore|vivante/i;
/** Chips that share the memory of the processor. */
const INTEGRATED = /intel|radeon(\(tm\))? (graphics|vega|\d{3}m)|vega \d+ graphics|apple|adreno|mali|microsoft/i;
const OWN_CARD = /nvidia|geforce|quadro|radeon(\(tm\))? (rx|pro|w\d)|arc(\(tm\))? [ab]\d{3}/i;

function tierOf({ gpu, touch, memory, cores }: Device): TierName {
  if (SOFTWARE.test(gpu)) return "weak";
  if (touch) {
    // iPhones report few cores for privacy, so the number says nothing about them.
    const small = (memory !== null && memory <= 2) || (cores <= 4 && !/apple/i.test(gpu));
    return small || WEAK_PHONE.test(gpu) ? "weak" : "phone";
  }
  if (OWN_CARD.test(gpu)) return "desktop";
  if (!INTEGRATED.test(gpu) && cores >= 12) return "desktop";
  return "laptop";
}

export function pickTier(backend: Backend, device: Device = readDevice()): Tier {
  const name = forced("tier") ?? tierOf(device);
  const plan = PLANS[name as TierName] ?? PLANS.laptop;
  const quality = { ...plan.quality, ...(name === "desktop" && backend === "webgl2" ? WEBGL_DESKTOP : {}) };
  return { ...plan, name: name as TierName, quality: { ...quality, ...forcedQuality() } };
}

export function readDevice(): Device {
  const { deviceMemory } = navigator as Navigator & { deviceMemory?: number };
  return {
    gpu: gpuName(),
    touch: window.matchMedia("(pointer: coarse)").matches,
    memory: deviceMemory ?? null,
    cores: navigator.hardwareConcurrency || 4,
  };
}

/** Asks WebGL for the name of the graphics chip, because WebGPU does not tell a small one from a big one. */
function gpuName(): string {
  const gl = document.createElement("canvas").getContext("webgl2", { powerPreference: "high-performance" });
  if (!gl) return "";
  const plain = String(gl.getParameter(gl.RENDERER));
  // Firefox gives the name here and warns about the extension; Chrome and Safari need the extension.
  const info = /^webkit|^mozilla/i.test(plain) ? gl.getExtension("WEBGL_debug_renderer_info") : null;
  const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : plain;
  // Frees the context at once; Firefox would write a warning about it to the console.
  if (info) gl.getExtension("WEBGL_lose_context")?.loseContext();
  return name;
}

const forced = (name: string): string | null => new URLSearchParams(window.location.search).get(name);

/** `?tier=phone` and `?quality=airSteps:0,samples:1` try a tier or a lever on any device. */
function forcedQuality(): Partial<WorldQuality> {
  const pairs = (forced("quality") ?? "").split(",").map((pair) => pair.split(":"));
  return Object.fromEntries(pairs.filter(([, value]) => value).map(([lever, value]) => [lever, Number(value)]));
}
