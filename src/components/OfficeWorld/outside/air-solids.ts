import { boxBlock, plateBlock, postBlock, roofBlock, type Block } from "../sim/blocks.ts";
import type { Crown } from "../sim/solids.ts";
import { COURT_CROWNS } from "./court-trees.ts";
import { STREET_Y } from "./layout.ts";
import { PALMS } from "./motel-layout.ts";
import { lotsInReach, roadSolids, solidsOf, type Shape } from "./quarter-solids.ts";
import { signSolids } from "./sign-solids.ts";
import { OPEN_AIR } from "./sites.ts";

/** What the drone meets over the quarter, made in small pieces: one for the road, and one for every few lots. */

export type AirPiece = { blocks: Block[]; crowns: Crown[] };

/** Metres around the air in which a thing still counts: the camera flies behind the drone. */
const ROOM = 0.6;
const LOTS = 2;

const inReach = ({ min, max }: Pick<Block, "min" | "max">): boolean =>
  OPEN_AIR.some((air) => [0, 1, 2].every((axis) => min[axis] < air.max[axis] + ROOM && max[axis] > air.min[axis] - ROOM));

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

/** The welcome sign on its island. */
function sign(): Block[] {
  const { boxes, prisms } = signSolids();
  return [
    ...boxes.map(({ min, max }) => boxBlock([min[0], max[0]], [min[1], max[1]], [min[2], max[2]])),
    ...prisms.map(({ outline, z0, z1 }) => plateBlock(outline, [z0, z1])),
  ];
}

/** The crowns of the palms and trees that belong to a building. Their trunks are in its own collider. */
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
