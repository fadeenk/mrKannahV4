/** Everybody who may walk through the quarter, dressed by hand. The first ones are there on the weakest device too. */

export type Outfit = {
  /** Metres, and how broad the body is: 1 is usual. */
  tall: number;
  broad?: number;
  /** How large the head is for the body: more for a child. */
  head?: number;
  /** Narrow waist, wide hips. */
  waisted?: boolean;
  skin: string;
  hair: string;
  cut: "short" | "bob" | "long" | "tail" | "bun" | "bald";
  hat?: { kind: "cap" | "sun"; color: string };
  top: { color: string; sleeves: "none" | "short" | "long"; loose?: boolean };
  /** A dress takes the colour of the top. */
  legs: { kind: "trousers" | "shorts" | "skirt" | "dress"; color: string };
  shoes: string;
  bag?: { kind: "tote" | "backpack"; color: string };
  umbrella?: string;
  /** Who or what comes along, and its colour. */
  with?: "dog" | "stroller" | "bicycle" | "child";
  tint?: string;
};

const SKIN = { pale: "#e2b496", light: "#d29d78", olive: "#b9805a", brown: "#8a5636", dark: "#5a3622" } as const;
const HAIR = { black: "#17120f", brown: "#3e2718", chestnut: "#6b4024", blond: "#c39a5a", red: "#8d3f1c", grey: "#a9a59f" } as const;
const DENIM = "#4c5a6e";

export const CAST: readonly Outfit[] = [
  { tall: 1.68, waisted: true, skin: SKIN.light, hair: HAIR.chestnut, cut: "tail", top: { color: "#c9565a", sleeves: "none" }, legs: { kind: "shorts", color: "#2c3550" }, shoes: "#f2f0ea", with: "dog", tint: "#b98a55", umbrella: "#f0c23c" },
  { tall: 1.81, broad: 1.08, skin: SKIN.brown, hair: HAIR.black, cut: "short", top: { color: "#f3efe4", sleeves: "short", loose: true }, legs: { kind: "trousers", color: DENIM }, shoes: "#c9b79a", hat: { kind: "cap", color: "#c8402f" }, umbrella: "#27303c" },
  { tall: 1.66, waisted: true, skin: SKIN.pale, hair: HAIR.blond, cut: "long", top: { color: "#d9a647", sleeves: "none" }, legs: { kind: "dress", color: "#d9a647" }, shoes: "#d8c3a0", bag: { kind: "tote", color: "#7a4a2a" }, umbrella: "#c8362f" },
  { tall: 1.74, skin: SKIN.olive, hair: HAIR.black, cut: "short", top: { color: "#5d8496", sleeves: "short" }, legs: { kind: "shorts", color: "#cdb88f" }, shoes: "#3b3b3f", with: "stroller", tint: "#d9623b", umbrella: "#2b4a7a" },
  { tall: 1.46, broad: 0.94, skin: SKIN.light, hair: HAIR.brown, cut: "short", top: { color: "#6d9a66", sleeves: "short" }, legs: { kind: "shorts", color: "#39414f" }, shoes: "#e9e6de", hat: { kind: "cap", color: "#e8e3d6" }, with: "bicycle", tint: "#d63a34" },
  { tall: 1.77, broad: 1.18, skin: SKIN.pale, hair: HAIR.grey, cut: "bald", top: { color: "#c4825c", sleeves: "short", loose: true }, legs: { kind: "shorts", color: "#8d8a7d" }, shoes: "#f0ede4", hat: { kind: "sun", color: "#dcc79a" }, umbrella: "#3a6e52" },
  { tall: 1.7, waisted: true, skin: SKIN.dark, hair: HAIR.black, cut: "bun", top: { color: "#f7f3ea", sleeves: "short" }, legs: { kind: "skirt", color: "#3d8781" }, shoes: "#cbb08c", bag: { kind: "tote", color: "#e2a23a" }, umbrella: "#7a3b8c" },
  { tall: 1.83, skin: SKIN.light, hair: HAIR.brown, cut: "short", top: { color: "#6c8f4e", sleeves: "long" }, legs: { kind: "trousers", color: "#3a3f49" }, shoes: "#6a4630", bag: { kind: "backpack", color: "#c9622d" }, umbrella: "#23282e" },
  { tall: 1.64, waisted: true, skin: SKIN.olive, hair: HAIR.black, cut: "long", top: { color: "#e9e3f2", sleeves: "short" }, legs: { kind: "trousers", color: "#66788c" }, shoes: "#f2f0ea", with: "child", tint: "#ef6f8f", umbrella: "#e06f8e" },
  { tall: 1.76, skin: SKIN.brown, hair: HAIR.black, cut: "short", top: { color: "#b04a45", sleeves: "none", loose: true }, legs: { kind: "shorts", color: "#efece2" }, shoes: "#e9453b", umbrella: "#3c4148" },
  { tall: 1.72, waisted: true, skin: SKIN.pale, hair: HAIR.red, cut: "bob", top: { color: "#4a6f98", sleeves: "none" }, legs: { kind: "dress", color: "#4a6f98" }, shoes: "#efe7d8", hat: { kind: "sun", color: "#efe0b8" }, umbrella: "#e8e2d2" },
  { tall: 1.79, broad: 1.1, skin: SKIN.olive, hair: HAIR.brown, cut: "short", top: { color: "#8fb7d8", sleeves: "short", loose: true }, legs: { kind: "trousers", color: "#b5a583" }, shoes: "#54402f", with: "dog", tint: "#2b2622", umbrella: "#2d3f5e" },
  { tall: 1.69, waisted: true, skin: SKIN.light, hair: HAIR.chestnut, cut: "bun", top: { color: "#3b3f46", sleeves: "none" }, legs: { kind: "trousers", color: "#23262c" }, shoes: "#ff7c5c", umbrella: "#59a6a6" },
  { tall: 1.86, skin: SKIN.dark, hair: HAIR.black, cut: "bald", top: { color: "#f0d9b5", sleeves: "short", loose: true }, legs: { kind: "trousers", color: "#6c7787" }, shoes: "#f5f3ee", umbrella: "#c8a23a" },
  { tall: 1.62, waisted: true, broad: 1.08, skin: SKIN.brown, hair: HAIR.black, cut: "bob", top: { color: "#bd6286", sleeves: "short" }, legs: { kind: "trousers", color: "#f0ebe0" }, shoes: "#caa36b", bag: { kind: "tote", color: "#3f5f86" }, umbrella: "#d14f3f" },
  { tall: 1.75, skin: SKIN.pale, hair: HAIR.blond, cut: "short", top: { color: "#efeee9", sleeves: "short" }, legs: { kind: "shorts", color: "#566578" }, shoes: "#2f3338", with: "bicycle", tint: "#2f7fa8" },
  { tall: 1.67, waisted: true, skin: SKIN.dark, hair: HAIR.black, cut: "tail", top: { color: "#e2c06c", sleeves: "short" }, legs: { kind: "shorts", color: "#4c5a6e" }, shoes: "#f2f0ea", bag: { kind: "backpack", color: "#5a3f78" }, umbrella: "#3f7f5f" },
  { tall: 1.73, broad: 1.12, skin: SKIN.light, hair: HAIR.grey, cut: "short", top: { color: "#7a4f8c", sleeves: "short", loose: true }, legs: { kind: "trousers", color: "#8c7a60" }, shoes: "#4a3a2e", hat: { kind: "cap", color: "#e6ddc8" }, umbrella: "#2e3238" },
  { tall: 1.65, waisted: true, skin: SKIN.olive, hair: HAIR.brown, cut: "long", top: { color: "#f3f1ea", sleeves: "none" }, legs: { kind: "skirt", color: "#c65a3a" }, shoes: "#d9c39c", umbrella: "#4b6fa5" },
  { tall: 1.8, skin: SKIN.olive, hair: HAIR.black, cut: "short", top: { color: "#2e7a62", sleeves: "short" }, legs: { kind: "shorts", color: "#c7b996" }, shoes: "#e8e4da", bag: { kind: "backpack", color: "#30343b" }, umbrella: "#a8452f" },
  { tall: 1.71, waisted: true, skin: SKIN.light, hair: HAIR.blond, cut: "tail", top: { color: "#72c1c9", sleeves: "none" }, legs: { kind: "trousers", color: "#30394a" }, shoes: "#f27ba0", umbrella: "#d8d3c4" },
  { tall: 1.78, broad: 1.05, skin: SKIN.brown, hair: HAIR.black, cut: "short", top: { color: "#dfe4e8", sleeves: "long" }, legs: { kind: "trousers", color: "#2f3b55" }, shoes: "#3a2c22", umbrella: "#23262b" },
  { tall: 1.63, waisted: true, skin: SKIN.pale, hair: HAIR.grey, cut: "bob", top: { color: "#b9d08b", sleeves: "short", loose: true }, legs: { kind: "trousers", color: "#d9cdb4" }, shoes: "#f0ece2", with: "dog", tint: "#e8e1d2", umbrella: "#8a5aa0" },
  { tall: 1.77, skin: SKIN.light, hair: HAIR.brown, cut: "short", top: { color: "#c98450", sleeves: "short" }, legs: { kind: "shorts", color: "#3f4650" }, shoes: "#e9e6de", umbrella: "#355a88" },
];
