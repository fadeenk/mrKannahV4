// Third-party assets in the 3D studio scene. Source of truth: design/office/v2/ASSETS.md.

export type CreditLicence = "CC BY 4.0" | "CC0";

export type OfficeCredit = {
  title: string;
  author: string;
  sourceUrl: string;
  licence: CreditLicence;
  licenceUrl: string;
  /** False for assets fetched but not in the scene. The credits page skips them. */
  used: boolean;
};

export const CC_BY_URL = "https://creativecommons.org/licenses/by/4.0/";
export const CC0_URL = "https://creativecommons.org/publicdomain/zero/1.0/";

const sketchfab = (title: string, author: string, slug: string, used = true): OfficeCredit => ({
  title,
  author,
  sourceUrl: `https://sketchfab.com/3d-models/${slug}`,
  licence: "CC BY 4.0",
  licenceUrl: CC_BY_URL,
  used,
});

const polyHaven = (title: string, author: string, slug: string, used = true): OfficeCredit => ({
  title,
  author,
  sourceUrl: `https://polyhaven.com/a/${slug}`,
  licence: "CC0",
  licenceUrl: CC0_URL,
  used,
});

export const CC_BY_CREDITS: OfficeCredit[] = [
  sketchfab("Apple iMac 27 Retina", "Ren Viro Store", "apple-imac-27-retina-a6d933f77e9a494e85a4232dbd975b9f", false),
  sketchfab("Apple Magic Keyboard", "infohack", "apple-magic-keyboard-faa71198d6884781bf8a9cf89a26b930"),
  sketchfab("apple magic mouse", "Umezawa", "apple-magic-mouse-daeb7e227e7f4a77b39ac8a99f7a9e93"),
  sketchfab("Headphone with stand", "Halil Kantarci", "headphone-with-stand-4ffedc9bffad4a549f6e0a46b0f92b05"),
  sketchfab("Pioneer DDJ-SB3", "Howie Duhzit", "pioneer-ddj-sb3-ade0c945b1cd42f39463e0168d2dea5f"),
  sketchfab("Raspberry Pi 3", "JoSaCo", "raspberry-pi-3-2d308283fc0f4d27b81f17a2793c5c4d"),
  sketchfab("Bonsai Tree - garden", "Brian Trepanier", "bonsai-tree-garden-1f81be426d4248429e0b13acc7c8d8ce"),
  sketchfab("Bonsai Tree Scan", "sixonetwo", "bonsai-tree-scan-cad29bc99e85403690e7cee38df65d6a", false),
  sketchfab("Four star Dragon Ball", "biskui", "four-star-dragon-ball-29e24631f7e84760ab87c55398f884a5"),
  sketchfab("Dice", "Geug", "dice-4091e2ef8de54644a5ab68a646d8d9ca"),
  sketchfab("Soccer Ball", "tinmanjuggernaut", "soccer-ball-88590cf1e42e44bfb85ce3b6b1959648"),
  sketchfab("Gamepad", "Citron Vert", "gamepad-6601e19714d349d1892eead6fcc509da"),
];

export const CC0_CREDITS: OfficeCredit[] = [
  polyHaven("Oak Wood Planks", "Dimitrios Savva", "oak_wood_planks"),
  polyHaven("White Stucco", "Amal Kumar", "white_stucco"),
  polyHaven("Oak Veneer 01", "Jenelle van Heerden", "oak_veneer_01"),
  polyHaven("Rough Linen", "colormass, Rico Cilliers", "rough_linen"),
  polyHaven("Concrete Floor 02", "Rob Tuytel", "concrete_floor_02"),
  polyHaven("Wall Clock", "PierreB3D", "wall_clock"),
  polyHaven("Kloofendal 43d Clear (Pure Sky)", "Greg Zaal", "kloofendal_43d_clear_puresky"),
  polyHaven("Moonless Golf", "Greg Zaal", "moonless_golf"),
  polyHaven("Football", "Amal Kumar", "football", false),
];

export type TrademarkArt = {
  title: string;
  publisher: string;
  sourceUrl: string;
};

/** Third-party board-game box art kept on purpose. None of it is under a Creative Commons licence. */
export const TRADEMARK_ART: readonly TrademarkArt[] = [
  {
    title: "Betrayal at House on the Hill (2nd Edition)",
    publisher: "Avalon Hill, a Hasbro brand",
    sourceUrl:
      "https://instructions.hasbro.com/en-us/instruction/avalon-hill-betrayal-at-house-on-the-hill-second-edition-cooperative-board-game",
  },
  {
    title: "Tsuro: The Game of the Path",
    publisher: "Calliope Games",
    sourceUrl: "https://calliopegames.com/shop/tsuro-the-game-of-the-path",
  },
  {
    title: "EXIT: The Game – The Abandoned Cabin",
    publisher: "KOSMOS and Thames & Kosmos",
    sourceUrl: "https://thamesandkosmos.com/products/exit-abandoned-cabin",
  },
  {
    title: "EXIT: The Game – The Pharaoh's Tomb",
    publisher: "KOSMOS and Thames & Kosmos",
    sourceUrl: "https://thamesandkosmos.com/products/exit-pharaohs-tomb",
  },
  {
    title: "EXIT: The Game - Advent Calendar - The Missing Hollywood Star",
    publisher: "KOSMOS and Thames & Kosmos",
    sourceUrl: "https://thamesandkosmos.com/products/exit-the-game-advent-calendar-the-missing-hollywood-star",
  },
];
