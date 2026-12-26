// Third-party assets in the 3D studio scene. Source of truth: design/office/v2/ASSETS.md.

export type CreditLicence = "BSD 3-Clause" | "CC BY 4.0" | "CC0" | "MIT" | "NASA media guidelines" | "public domain";

export type OfficeCredit = {
  title: string;
  author: string;
  sourceUrl: string;
  licence: CreditLicence;
  licenceUrl: string;
  /** False for assets fetched but not in the scene. The credits page skips them. */
  used: boolean;
  /** /office-next has something else in its place. */
  onlyInOffice?: boolean;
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
  {
    ...sketchfab("Bonsai Tree - garden", "Brian Trepanier", "bonsai-tree-garden-1f81be426d4248429e0b13acc7c8d8ce"),
    onlyInOffice: true,
  },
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

/** Only in /office-next. */
export const WORLD_CC0_CREDITS: OfficeCredit[] = [
  polyHaven("Pine Bark", "Dimitrios Savva", "pine_bark"),
];

/** Only in /office-next, as the next two. The credits page names each of the three in a sentence of its own. */
export const MOSS_CREDIT: OfficeCredit = {
  title: "Moss 002",
  author: "ambientCG",
  sourceUrl: "https://ambientcg.com/view?id=Moss002",
  licence: "CC0",
  licenceUrl: CC0_URL,
  used: true,
};

/** The land on the globe. */
export const GLOBE_CREDIT: OfficeCredit = {
  title: "Natural Earth",
  author: "Natural Earth",
  sourceUrl: "https://www.naturalearthdata.com/",
  licence: "public domain",
  licenceUrl: "https://www.naturalearthdata.com/about/terms-of-use/",
  used: true,
};

/** The outlines of the mountains behind the city. */
export const TERRAIN_CREDIT: OfficeCredit = {
  title: "3DEP, SRTM and GMTED2010 terrain data",
  author: "U.S. Geological Survey",
  sourceUrl: "https://www.usgs.gov/",
  licence: "public domain",
  licenceUrl: "https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits",
  used: true,
};

/** Only in /office-next. */
export const NASA_CREDITS: OfficeCredit[] = [
  {
    title: "CGI Moon Kit",
    author: "NASA's Scientific Visualization Studio, Ernie Wright (USRA) and Noah Petro (NASA/GSFC)",
    sourceUrl: "https://svs.gsfc.nasa.gov/4720",
    licence: "NASA media guidelines",
    licenceUrl: "https://www.nasa.gov/nasa-brand-center/images-and-media/",
    used: true,
  },
];

/** Code in /office-next that follows someone else's: src/components/OfficeWorld/render/enlarge.ts. */
export const FILTER_CREDIT: OfficeCredit = {
  title: "FidelityFX Super Resolution 1",
  author: "Advanced Micro Devices, Inc.",
  sourceUrl: "https://github.com/GPUOpen-Effects/FidelityFX-FSR",
  licence: "MIT",
  licenceUrl: "https://github.com/GPUOpen-Effects/FidelityFX-FSR/blob/master/license.txt",
  used: true,
};

/** The same for src/components/OfficeWorld/render/edges.ts. NVIDIA's own repository is gone. */
export const EDGES_CREDIT: OfficeCredit = {
  title: "FXAA 3.11",
  author: "NVIDIA Corporation",
  sourceUrl: "https://archive.org/details/nvidiagame-works-graphics-samples-master",
  licence: "BSD 3-Clause",
  licenceUrl: "https://opensource.org/license/bsd-3-clause",
  used: true,
};

export type TrademarkArt = {
  title: string;
  publisher: string;
  sourceUrl: string;
  /** The board games stand in /office and /office-next, everything else only in /office-next. */
  kind: "game" | "tile" | "book" | "video" | "event";
};

/**
 * Third-party box and tile art, book covers and spines, a video still and an event's logo, shown on purpose. None of it is under a Creative Commons licence.
 * design/office/next/books holds the edition and the sources of each book.
 */
export const TRADEMARK_ART: readonly TrademarkArt[] = [
  {
    title: "Betrayal at House on the Hill (2nd Edition)",
    publisher: "Avalon Hill, a Hasbro brand",
    sourceUrl:
      "https://instructions.hasbro.com/en-us/instruction/avalon-hill-betrayal-at-house-on-the-hill-second-edition-cooperative-board-game",
    kind: "game",
  },
  {
    title: "Betrayal at House on the Hill (2nd Edition), room tiles",
    publisher: "Avalon Hill, a Hasbro brand",
    sourceUrl: "https://media.wizards.com/2015/rules/betrayal_rules.pdf",
    kind: "tile",
  },
  {
    title: "Advance with Arkus: Fadee Kannah | How does your phone know the time?",
    publisher: "ArkusNexus",
    sourceUrl: "https://www.youtube.com/watch?v=QhwqGWq72rc",
    kind: "video",
  },
  {
    title: "San Diego Startup Week",
    publisher: "Startup San Diego",
    sourceUrl: "https://sandiegostartupweek.org/",
    kind: "event",
  },
  {
    title: "Tsuro: The Game of the Path",
    publisher: "Calliope Games",
    sourceUrl: "https://calliopegames.com/shop/tsuro-the-game-of-the-path",
    kind: "game",
  },
  {
    title: "EXIT: The Game – The Abandoned Cabin",
    publisher: "KOSMOS and Thames & Kosmos",
    sourceUrl: "https://thamesandkosmos.com/products/exit-abandoned-cabin",
    kind: "game",
  },
  {
    title: "EXIT: The Game – The Pharaoh's Tomb",
    publisher: "KOSMOS and Thames & Kosmos",
    sourceUrl: "https://thamesandkosmos.com/products/exit-pharaohs-tomb",
    kind: "game",
  },
  {
    title: "EXIT: The Game - Advent Calendar - The Missing Hollywood Star",
    publisher: "KOSMOS and Thames & Kosmos",
    sourceUrl: "https://thamesandkosmos.com/products/exit-the-game-advent-calendar-the-missing-hollywood-star",
    kind: "game",
  },
  {
    title: "Atomic Habits",
    publisher: "Penguin Random House LLC (Avery)",
    sourceUrl: "https://www.penguinrandomhouse.com/books/543993/atomic-habits-by-james-clear/",
    kind: "book",
  },
  {
    title: "An Elegant Puzzle",
    publisher: "Stripe Press (Stripe, Inc.)",
    sourceUrl: "https://bookshop.org/book/9781732265189",
    kind: "book",
  },
  {
    title: "How to Win Friends & Influence People",
    publisher: "Simon & Schuster, LLC (Gallery Books)",
    sourceUrl:
      "https://www.simonandschuster.com/books/How-to-Win-Friends-and-Influence-People/Dale-Carnegie/9780671027032",
    kind: "book",
  },
  {
    title: "Ready Player One",
    publisher: "Penguin Random House LLC (Ballantine Books)",
    sourceUrl: "https://www.penguinrandomhouse.com/books/209887/ready-player-one-by-ernest-cline/",
    kind: "book",
  },
  {
    title: "The Myth of the Goddess",
    publisher: "Penguin Random House LLC (Penguin Books)",
    sourceUrl: "https://www.penguinrandomhouse.com/books/324413/the-myth-of-the-goddess-by-jules-cashford/",
    kind: "book",
  },
  {
    title: "World Mythology",
    publisher: "McGraw-Hill (NTC Publishing Group)",
    sourceUrl: "https://archive.org/details/worldmythologyan0000rose_n1e3",
    kind: "book",
  },
  {
    title: "Your Money or Your Life",
    publisher: "Penguin Random House LLC (Penguin Books)",
    sourceUrl:
      "https://www.penguinrandomhouse.com/books/303637/your-money-or-your-life-by-vicki-robin-and-joe-dominguez-foreword-by-mr-money-mustache/9780143115762/",
    kind: "book",
  },
  {
    title: "Zero to One",
    publisher: "Penguin Random House LLC (Crown Currency)",
    sourceUrl: "https://www.penguinrandomhouse.com/books/234730/zero-to-one-by-peter-thiel-with-blake-masters/",
    kind: "book",
  },
  {
    title: "Steins;Gate Volume 1",
    publisher: "Yomi Sarachi; 5pb. Inc. / Nitroplus; UDON Entertainment (English edition)",
    sourceUrl:
      "https://web.archive.org/web/20170720024950/http://www.udonentertainment.com/blog/product/steinsgate-vol-1",
    kind: "book",
  },
  {
    title: "Gurren Lagann Art Works",
    publisher: "GAINAX; UDON Entertainment (English edition)",
    sourceUrl:
      "https://web.archive.org/web/20170830011606/http://www.udonentertainment.com/blog/product/gurren-lagann-art-works",
    kind: "book",
  },
  {
    title: "Log Horizon, Vol. 1 (manga)",
    publisher: "Kazuhiro Hara, Mamare Touno / Yen Press",
    sourceUrl: "https://yenpress.com/titles/9780316383066-log-horizon-vol-1-manga",
    kind: "book",
  },
  {
    title: "Parasyte 1",
    publisher: "Hitoshi Iwaaki / Kodansha",
    sourceUrl: "https://www.penguinrandomhouse.com/books/643085/parasyte-1-by-hitoshi-iwaaki/9781612620732/",
    kind: "book",
  },
];
