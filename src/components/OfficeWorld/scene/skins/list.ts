import type { MakeSkin } from "./body";

/**
 * A picture in a circle of 28 units: its ground, and paths in one colour each, filled or as a line of this width. No
 * gradients: the browser would build a shader for each when the panel opens, and the picture would stop.
 */
export type Sign = { ground: string; marks: readonly (readonly [path: string, color: string, line?: number])[] };

/** What opens a skin: the dragon that came, or the goals of one visit. */
export type Giver = "dragon" | "goals";

export type Skin = {
  id: string;
  name: string;
  by: Giver;
  /** Its small picture in the panel. */
  sign: Sign;
  /** The hubs of the rotors wear this plain colour with the skin, and so does the shell until the skin is ready. Linear RGB. */
  color: readonly [number, number, number];
  /** A few kilobytes. First in line, because the first picture may need it and does not wait for it. */
  load: () => Promise<{ default: MakeSkin }>;
};

/** The skins of the landing pad, in its order. A skin that leaves this list is gone everywhere. */
export const SKINS = [
  {
    id: "soccer",
    name: "Soccer ball",
    by: "goals",
    sign: { ground: "#f3f3ef", marks: [["M14 9.2 14 4.4M9.4 12.5 4.9 11M16.8 17.9 19.6 21.8M18.6 12.5 23.1 11M11.2 17.9 8.4 21.8M9.4 2.9 4.9 6.2M18.6 2.9 23.1 6.2M2 14.9 3.8 20.3M24.2 20.3 26 14.9M16.8 25.7 11.2 25.7", "#5f676f", 0.9], ["M16.8 17.9 18.6 12.5 14 9.2 9.4 12.5 11.2 17.9ZM11.2 0.5 9.4 2.9 14 4.4 18.6 2.9 16.8 0.5ZM0.3 12.5 2 14.9 4.9 11 4.9 6.2 2 7.1ZM24.2 23.3 24.2 20.3 19.6 21.8 16.8 25.7 19.6 26.6ZM26 7.1 23.1 6.2 23.1 11 26 14.9 27.7 12.5ZM8.4 26.6 11.2 25.7 8.4 21.8 3.8 20.3 3.8 23.3Z", "#14171b"]] },
    color: [0.8, 0.8, 0.78],
    load: () => import(/* webpackFetchPriority: "high" */ "./soccer"),
  },
  {
    id: "scales",
    name: "Golden dragon scales",
    by: "dragon",
    sign: { ground: "#a9690f", marks: [["M7.2 8a3.4 3.4 0 0 0 6.8 0a3.4 3.4 0 0 0 6.8 0M3.8 13.4a3.4 3.4 0 0 0 6.8 0a3.4 3.4 0 0 0 6.8 0a3.4 3.4 0 0 0 6.8 0M7.2 18.8a3.4 3.4 0 0 0 6.8 0a3.4 3.4 0 0 0 6.8 0", "#ffd97a", 1.7]] },
    color: [0.62, 0.3, 0.05],
    load: () => import(/* webpackFetchPriority: "high" */ "./scales"),
  },
  {
    id: "amber",
    name: "Dragon Ball amber",
    by: "dragon",
    sign: { ground: "#f2901c", marks: [["M14 6.6 15.9 11.6 21.2 11.9 17 15.2 18.4 20.4 14 17.4 9.6 20.4 11 15.2 6.8 11.9 12.1 11.6Z", "#a5140a"]] },
    color: [0.62, 0.14, 0.006],
    load: () => import(/* webpackFetchPriority: "high" */ "./amber"),
  },
  {
    id: "galaxy",
    name: "Spiral galaxy",
    by: "dragon",
    sign: { ground: "#1b1250", marks: [["M14 14c0-3 5-4 6.6 0s-3 9-8.6 7.6M14 14c0 3-5 4-6.6 0s3-9 8.6-7.6", "#a99bff", 1.9], ["M14 11.8a2.2 2.2 0 1 0 .01 0Z", "#ffe2b4"]] },
    color: [0.03, 0.022, 0.09],
    load: () => import(/* webpackFetchPriority: "high" */ "./galaxy"),
  },
  {
    id: "neon",
    name: "Las Vegas neon",
    by: "dragon",
    sign: { ground: "#150d24", marks: [["M5 17.5 10.5 8.5 14 14.5 17.5 8.5 23 17.5", "#ff3ba6", 1.9], ["M7.5 21.5H20.5", "#2fe0ff", 1.9]] },
    color: [0.014, 0.01, 0.022],
    load: () => import(/* webpackFetchPriority: "high" */ "./neon"),
  },
  {
    id: "embers",
    name: "Embers in black rock",
    by: "dragon",
    sign: { ground: "#1d1512", marks: [["M3.5 11 9.5 13.5 13 9 12 2.5M9.5 13.5 11 19.5 6.5 23.5M11 19.5 17.5 17.5 25 20.5M17.5 17.5 18.5 11.5 13 9M18.5 11.5 24.5 8.5", "#ff8a2c", 1.5]] },
    color: [0.022, 0.02, 0.021],
    load: () => import(/* webpackFetchPriority: "high" */ "./embers"),
  },
  {
    id: "chrome",
    name: "Liquid chrome",
    by: "dragon",
    sign: { ground: "#93a1b0", marks: [["M2.8 9.5C9 5.5 14 12 25.2 9.5 24 5 20 1.5 14 1.5S4 5 2.8 9.5Z", "#f3f8fd"], ["M1.7 14.5C9 11 16 18 26.3 14.2 26.3 16 26 17.5 25.3 19 17 21.5 9 15.5 2.2 17.5Z", "#28323d"]] },
    color: [0.6, 0.62, 0.66],
    load: () => import(/* webpackFetchPriority: "high" */ "./chrome"),
  },
] as const satisfies readonly Skin[];

export type SkinId = (typeof SKINS)[number]["id"];

export function skinOf(id: string, skins: readonly Skin[] = SKINS): Skin | undefined {
  return skins.find((skin) => skin.id === id);
}
