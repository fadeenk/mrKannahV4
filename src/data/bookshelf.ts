import type { Vec3 } from "@site/src/data/office-scene";

/**
 * The books on the shelf of /office-next, and where each one stands. The build of the shelf writes this file from
 * design/office/next/books/*.json and parts/back_books.py: change those, then run part.py.
 */

export type ShelfBook = {
  /** Also the name of its node in back.glb: DYN_book_<id>. */
  id: string;
  title: string;
  author: string;
  /** Page of Fadee's own notes on it. */
  notes?: string;
  manga?: true;
  /** Middle and half size of the space it takes on the shelf, metres. */
  at: Vec3;
  half: Vec3;
  /** Height, width and thickness, metres. */
  size: Vec3;
  /** The turn it stands in on the shelf (x, y, z, w). At no turn its front cover faces the room, upright. */
  rest: readonly [number, number, number, number];
  /** The side the binding is on when the front cover faces you. */
  binding: "left" | "right";
};

export const SHELF_BOOKS: readonly ShelfBook[] = [
  {
    id: "zero-to-one",
    title: "Zero to One",
    author: "Peter Thiel with Blake Masters",
    notes: "/blog/Books/zeroToOne",
    at: [3.124, 1.7195, -2.7608],
    half: [0.0725, 0.1083, 0.0326],
    size: [0.2164, 0.144, 0.0218],
    rest: [-0.0958, -0.0092, -0.0009, 0.9954],
    binding: "left",
  },
  {
    id: "elegant-puzzle",
    title: "An Elegant Puzzle",
    author: "Will Larson",
    notes: "/blog/Books/elegantPuzzle",
    at: [3.2839, 1.7261, -2.7426],
    half: [0.0153, 0.1181, 0.0788],
    size: [0.2362, 0.1575, 0.0279],
    rest: [0, 0.7093, -0, 0.7049],
    binding: "left",
  },
  {
    id: "your-money-or-your-life",
    title: "Your Money or Your Life",
    author: "Vicki Robin and Joe Dominguez",
    notes: "/blog/Books/YourMoney",
    at: [3.3091, 1.7057, -2.7271],
    half: [0.0091, 0.0976, 0.0643],
    size: [0.1953, 0.1285, 0.018],
    rest: [0, 0.7076, -0, 0.7066],
    binding: "left",
  },
  {
    id: "atomic-habits",
    title: "Atomic Habits",
    author: "James Clear",
    at: [2.8336, 1.3703, -2.775],
    half: [0.0801, 0.1194, 0.0387],
    size: [0.237, 0.1593, 0.0292],
    rest: [-0.0958, -0.007, -0.0007, 0.9954],
    binding: "left",
  },
  {
    id: "how-to-win-friends",
    title: "How to Win Friends & Influence People",
    author: "Dale Carnegie",
    at: [2.9766, 1.3528, -2.7301],
    half: [0.0102, 0.1048, 0.0675],
    size: [0.2096, 0.1349, 0.0203],
    rest: [0, 0.7072, -0, 0.707],
    binding: "left",
  },
  {
    id: "myth-of-the-goddess",
    title: "The Myth of the Goddess",
    author: "Anne Baring and Jules Cashford",
    at: [3.0063, 1.3649, -2.7399],
    half: [0.017, 0.1169, 0.0775],
    size: [0.2337, 0.1549, 0.0335],
    rest: [0, 0.7061, -0, 0.7081],
    binding: "left",
  },
  {
    id: "world-mythology",
    title: "World Mythology",
    author: "Donna Rosenberg",
    at: [3.046, 1.3623, -2.7403],
    half: [0.0216, 0.1143, 0.0778],
    size: [0.2286, 0.1549, 0.0406],
    rest: [0, 0.701, -0, 0.7131],
    binding: "left",
  },
  {
    id: "ready-player-one",
    title: "Ready Player One",
    author: "Ernest Cline",
    at: [3.2727, 1.3526, -2.7574],
    half: [0.0663, 0.1014, 0.0313],
    size: [0.2032, 0.1321, 0.0198],
    rest: [-0.1045, -0.0039, -0.0004, 0.9945],
    binding: "left",
  },
  {
    id: "steins-gate-1",
    title: "Steins;Gate, Vol. 1",
    author: "Yomi Sarachi, 5pb. and Nitroplus",
    manga: true,
    at: [3.2431, 0.9928, -2.745],
    half: [0.0107, 0.1048, 0.0732],
    size: [0.2096, 0.1461, 0.0191],
    rest: [-0, -0.7127, 0, 0.7015],
    binding: "right",
  },
  {
    id: "log-horizon-1",
    title: "Log Horizon, Vol. 1",
    author: "Kazuhiro Hara and Mamare Touno",
    manga: true,
    at: [3.2643, 0.9833, -2.7282],
    half: [0.0093, 0.0953, 0.0635],
    size: [0.1905, 0.127, 0.018],
    rest: [0, -0.7052, -0, 0.709],
    binding: "right",
  },
  {
    id: "parasyte-1",
    title: "Parasyte, Vol. 1",
    author: "Hitoshi Iwaaki",
    manga: true,
    at: [3.299, 0.9839, -2.7369],
    half: [0.0232, 0.096, 0.0635],
    size: [0.1905, 0.127, 0.023],
    rest: [0.0431, -0.7046, 0.0432, 0.7069],
    binding: "right",
  },
  {
    id: "gurren-lagann-artworks",
    title: "Gurren Lagann Art Works",
    author: "GAINAX",
    manga: true,
    at: [3.5297, 1.04, -2.8697],
    half: [0.1083, 0.152, 0.0344],
    size: [0.3048, 0.2159, 0.0191],
    rest: [-0.0785, -0.0054, -0.0004, 0.9969],
    binding: "right",
  },
];
