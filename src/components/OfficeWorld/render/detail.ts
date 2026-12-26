import {
  DataArrayTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
} from "three";

/**
 * Fine surface structure that the baked textures are too coarse to hold: the drone comes within a hand's
 * width of the walls. Generated at start, so it costs no download.
 */

const SIZE = 512;
/** Metres that one tile covers. */
export const DETAIL_TILE = 0.24;

type Height = (x: number, y: number) => number;

/** Tiling value noise with `cx` by `cy` cells over the tile. */
function noise(cx: number, cy: number, seed: number): Height {
  const table = new Float32Array(cx * cy);
  let s = seed;
  for (let i = 0; i < table.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    table[i] = s / 4294967296;
  }
  return (x, y) => {
    const fx = (x / SIZE) * cx;
    const fy = (y / SIZE) * cy;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const tx = fx - ix;
    const ty = fy - iy;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const x0 = ix % cx;
    const x1 = (ix + 1) % cx;
    const y0 = (iy % cy) * cx;
    const y1 = ((iy + 1) % cy) * cx;
    const top = table[y0 + x0] + (table[y0 + x1] - table[y0 + x0]) * sx;
    const low = table[y1 + x0] + (table[y1 + x1] - table[y1 + x0]) * sx;
    return top + (low - top) * sy;
  };
}

/** Rolled wall paint: soft round stipple over a faint unevenness. */
function plaster(): Height {
  const [a, b, c] = [noise(26, 26, 11), noise(61, 61, 12), noise(150, 150, 13)];
  return (x, y) => {
    const bumps = Math.max(0, a(x, y) - 0.42) * 1.5;
    return bumps * 0.55 + b(x, y) * 0.32 + c(x, y) * 0.12;
  };
}

/** Oak: long open pores along the grain, which runs along the tile's y. */
function oak(): Height {
  const [fibre, pore, broad] = [noise(190, 7, 21), noise(120, 26, 22), noise(22, 3, 23)];
  return (x, y) => {
    const cut = Math.max(0, pore(x, y) - 0.7) * 2.6;
    return fibre(x, y) * 0.34 + broad(x, y) * 0.26 + 0.4 - cut * 0.7;
  };
}

/** Plain weave, with threads of slightly different weight. */
function weave(): Height {
  const threads = 64;
  const [warp, weft, fuzz] = [noise(threads, 3, 31), noise(3, threads, 32), noise(256, 256, 33)];
  return (x, y) => {
    const u = (x / SIZE) * threads;
    const v = (y / SIZE) * threads;
    const over = (Math.floor(u) + Math.floor(v)) % 2 === 0;
    const across = Math.sin((u % 1) * Math.PI);
    const along = Math.sin((v % 1) * Math.PI);
    const body = over ? across * (0.62 + 0.38 * along) : along * (0.62 + 0.38 * across);
    return body * 0.78 + (over ? warp(x, y) : weft(x, y)) * 0.14 + fuzz(x, y) * 0.1;
  };
}

/** Powder-coated metal and lacquer: a very fine orange peel. */
function lacquer(): Height {
  const [a, b] = [noise(90, 90, 41), noise(210, 210, 42)];
  return (x, y) => a(x, y) * 0.6 + b(x, y) * 0.4;
}

const LAYERS = [plaster, oak, weave, lacquer] as const;

export type Detail = {
  /** 1-based, because three folds a material's zero numbers into another program. */
  layer: number;
  /** Tiles per default tile. */
  scale: number;
  /** Slope of the bumps. */
  bump: number;
  /** How much the structure darkens and roughens the surface. */
  tone: number;
  /** 1 when the grain runs along the wall's horizontal, 2 when it runs up or away. */
  turn: number;
};

const NONE: Detail = { layer: 1, scale: 1, bump: 0.02, tone: 0.01, turn: 1 };

/** Structure by the name of the v2 material. */
const BY_MATERIAL: readonly (readonly [RegExp, Detail])[] = [
  [/^Plaster|^TrimWhite/, { layer: 1, scale: 1, bump: 0.3, tone: 0.1, turn: 1 }],
  [/^OakPlanks/, { layer: 2, scale: 0.8, bump: 0.42, tone: 0.3, turn: 2 }],
  [/^Oak|Inlay$/, { layer: 2, scale: 1.3, bump: 0.26, tone: 0.24, turn: 1 }],
  [/^RugCharcoal/, { layer: 3, scale: 0.55, bump: 0.9, tone: 0.5, turn: 1 }],
  [/^DeskMat|^Felt/, { layer: 3, scale: 1.4, bump: 0.45, tone: 0.3, turn: 1 }],
  [/^DeskGrey|^CredenzaGrey|^TraySteel|^AluBlack|^FrameBlack|^GoalWhite/, { layer: 4, scale: 1, bump: 0.1, tone: 0.06, turn: 1 }],
];

export function detailFor(material: string): Detail {
  return BY_MATERIAL.find(([name]) => name.test(material))?.[1] ?? NONE;
}

/** RG: slope of the height, B: the height itself; one layer for each kind of surface. */
export function detailTexture(): DataArrayTexture {
  const data = new Uint8Array(SIZE * SIZE * 4 * LAYERS.length);
  const height = new Float32Array(SIZE * SIZE);
  LAYERS.forEach((make, layer) => {
    const h = make();
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) height[y * SIZE + x] = h(x, y);
    const at = (x: number, y: number): number => height[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
    let o = layer * SIZE * SIZE * 4;
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        data[o++] = 127.5 + Math.max(-1, Math.min(1, (at(x - 1, y) - at(x + 1, y)) * 2.4)) * 127.5;
        data[o++] = 127.5 + Math.max(-1, Math.min(1, (at(x, y - 1) - at(x, y + 1)) * 2.4)) * 127.5;
        data[o++] = Math.max(0, Math.min(1, at(x, y))) * 255;
        data[o++] = 255;
      }
  });
  const t = new DataArrayTexture(data, SIZE, SIZE, LAYERS.length);
  t.format = RGBAFormat;
  t.type = UnsignedByteType;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
