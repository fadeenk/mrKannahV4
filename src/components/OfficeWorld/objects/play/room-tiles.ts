import { Quaternion, Vector3 } from "three";
import type { Block } from "./die-physics.ts";

/**
 * Where the Betrayal room tiles lie beside the haunt die, for the die to bounce off. The model has no marks for them:
 * design/office/next/parts/room_tiles.py lays them there and holds the same places.
 */

/** Half the side and half the thickness of a tile, metres. */
const HALF = 0.043;
const HALF_THICK = 0.00105;

function pile(centre: [number, number, number], halfHeight: number, turn: [number, number, number, number]): Block {
  return {
    centre: new Vector3(...centre),
    half: new Vector3(HALF, halfHeight, HALF),
    turn: new Quaternion(...turn),
  };
}

export const ROOM_TILES: readonly Block[] = [
  // The Larder, flat on the shelf.
  pile([1.9555, 0.10605, -0.2985], HALF_THICK, [0, 0.99863, 0, 0.05234]),
  // The Master Bedroom, leaning on the corner of the Larder.
  pile([1.9935, 0.1078, -0.3475], HALF_THICK, [0.01005, -0.99895, 0.00979, 0.04362]),
  // The nine tiles that lie face down.
  pile([1.996, 0.11445, -0.196], 0.00945, [0, -0.99985, 0, 0.01745]),
];
