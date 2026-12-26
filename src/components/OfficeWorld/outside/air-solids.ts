import { boxBlock, plateBlock, postBlock, roofBlock, type Block } from "../sim/blocks.ts";
import type { Crown } from "../sim/solids.ts";
import { COURT_CROWNS } from "./court-trees.ts";
import { STREET_Y } from "./layout.ts";
import { PALMS } from "./motel-layout.ts";
import { lotsInReach, roadSolids, solidsOf, type Shape } from "./quarter-solids.ts";
import { signSolids } from "./sign-solids.ts";
import { OPEN_AIR } from "./sites.ts";

export type AirPiece = { blocks: Block[]; crowns: Crown[] };

const MARGIN = 0.6;
const LOTS = 2;

const inReach = ({ min, max }: Pick<Block, "min" | "max">): boolean =>
  OPEN_AIR.some((air) => [0, 1, 2].every((axis) => min[axis] < air.max[axis] + MARGIN && max[axis] > air.min[axis] - MARGIN));

function pieceOf(shapes: readonly Shape[]): AirPiece {
  const [blocks, crowns]: [Block[], Crown[]] = [[], []];
  for (const shape of shapes) {
    if (shape.form === "crown") crowns.push(shape);
    else if (shape.form === "box") blocks.push(boxBlock(shape.x, shape.y, shape.z, shape.thin));
    else if (shape.form === "post") blocks.push(postBlock(shape.x, shape.z, shape.r, shape.y));
    else blocks.push(roofBlock(shape.x, shape.y, shape.z, shape.along, [shape.hip, shape.hip]));
  }
  return { blocks: blocks.filter(inReach), crowns };
}

function sign(): Block[] {
  const { boxes, prisms } = signSolids();
  return [
    ...boxes.map(({ min, max }) => boxBlock([min[0], max[0]], [min[1], max[1]], [min[2], max[2]])),
    ...prisms.map(({ outline, z0, z1 }) => plateBlock(outline, [z0, z1])),
  ];
}

const gardens: readonly Crown[] = [
  ...PALMS.map(({ x, z, high }): Crown => ({ x, y: STREET_Y + high, z, r: 2 })),
  ...COURT_CROWNS,
];

export function* airSolids(): Generator<AirPiece, undefined> {
  const road = pieceOf(roadSolids());
  yield { blocks: [...road.blocks, ...sign().filter(inReach)], crowns: [...road.crowns, ...gardens] };
  const lots = lotsInReach();
  for (let n = 0; n < lots.length; n += LOTS) yield pieceOf(solidsOf(lots.slice(n, n + LOTS)));
}
