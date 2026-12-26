import { CAST, type Outfit } from "./people-cast.ts";
import { GRID } from "./traffic-roads.ts";

export type Walker = {
  outfit: Outfit;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  bend: number;
  start: number;
  speed: number;
};

const TRACK = { off: 0.6, bend: 1.2 } as const;

type BlockId = "home" | "right" | "left" | "rightTwo" | "leftTwo" | "rightThree";
const BLOCKS: Record<BlockId, { at: readonly [i0: number, i1: number, j: number]; speed: number; seen: readonly [side: 0 | 1 | 2 | 3, share: number] }> = {
  home: { at: [-1, 1, -1], speed: 1.2, seen: [2, 0.46] },
  right: { at: [-1, 0, 0], speed: 1.3, seen: [1, 0.45] },
  left: { at: [0, 1, 0], speed: 1.22, seen: [3, 0.55] },
  rightTwo: { at: [-1, 0, 1], speed: 1.36, seen: [1, 0.4] },
  leftTwo: { at: [0, 1, 1], speed: 3.1, seen: [3, 0.5] },
  rightThree: { at: [-1, 0, 2], speed: 1.25, seen: [1, 0.4] },
};

const PLACES: readonly (readonly [block: BlockId, ahead: number])[] = [
  ["right", -8], ["left", 12], ["left", -13], ["right", 17], ["leftTwo", 0], ["home", -13],
  ["right", -40], ["rightTwo", 4], ["left", 36], ["left", -50], ["right", 62], ["home", 27],
  ["left", 84], ["right", 110], ["right", -95], ["leftTwo", 170], ["left", -105], ["left", 140],
  ["right", 165], ["right", -150], ["home", -240], ["left", -165], ["rightTwo", 190], ["rightThree", 0],
];

const CHILD: Outfit = {
  tall: 1.12, broad: 1.06, skin: "#d29d78", hair: "#3e2718", cut: "tail", head: 1.32,
  top: { color: "#ef6f8f", sleeves: "short" }, legs: { kind: "shorts", color: "#4f8fc4" }, shoes: "#f6f2e8", bag: { kind: "backpack", color: "#ffd24a" }, umbrella: "#ffcf3f",
};
const BEHIND = 1.15;

export function blockAt([i0, i1, j]: readonly [number, number, number]): { x0: number; x1: number; z0: number; z1: number } {
  const half = (i: number): number => (i === 0 ? GRID.boulevard : GRID.avenue) + GRID.walk;
  return {
    x0: GRID.x + i0 * GRID.dx + half(i0),
    x1: GRID.x + i1 * GRID.dx - half(i1),
    z0: GRID.z + j * GRID.dz + GRID.street + GRID.walk,
    z1: GRID.z + (j + 1) * GRID.dz - GRID.street - GRID.walk,
  };
}

type Path = Pick<Walker, "x0" | "x1" | "z0" | "z1" | "bend">;
export const lengthOf = ({ x0, x1, z0, z1, bend }: Path): number => 2 * (x1 - x0 + z1 - z0 - 4 * bend + Math.PI * bend);

function alongSide({ x0, x1, z0, z1, bend }: Path, side: number, share: number): number {
  const [wide, deep, arc] = [x1 - x0 - 2 * bend, z1 - z0 - 2 * bend, (Math.PI / 2) * bend];
  const before = [0, wide + arc, wide + deep + 2 * arc, 2 * wide + deep + 3 * arc][side];
  return before + share * (side % 2 === 0 ? wide : deep);
}

export function pathAt(path: Path, s: number): { x: number; z: number; fx: number; fz: number } {
  const { x0, x1, z0, z1, bend } = path;
  const [wide, deep, arc] = [x1 - x0 - 2 * bend, z1 - z0 - 2 * bend, (Math.PI / 2) * bend];
  const half = wide + deep + 2 * arc;
  const at = ((s % (2 * half)) + 2 * half) % (2 * half);
  const flip = at >= half ? -1 : 1;
  const u = at >= half ? at - half : at;
  const quarter = (from: number): number => Math.max(0, Math.min(Math.PI / 2, (u - from) / bend));
  const angle = quarter(wide) + quarter(wide + arc + deep);
  const [cx, cz] = [Math.min(u, wide) - wide / 2, Math.max(0, Math.min(deep, u - wide - arc)) - deep / 2];
  return {
    x: (x0 + x1) / 2 + flip * (cx + Math.sin(angle) * bend),
    z: (z0 + z1) / 2 + flip * (cz - Math.cos(angle) * bend),
    fx: flip * Math.cos(angle),
    fz: flip * Math.sin(angle),
  };
}

export function walkers(share: number): Walker[] {
  const people: Walker[] = [];
  PLACES.slice(0, Math.ceil(PLACES.length * share)).forEach(([id, off], k) => {
    const { at, speed, seen } = BLOCKS[id];
    const edge = blockAt(at);
    const { off: out, bend } = TRACK;
    const path: Path = { x0: edge.x0 - out, x1: edge.x1 + out, z0: edge.z0 - out, z1: edge.z1 + out, bend };
    const long = lengthOf(path);
    const start = (alongSide(path, ...seen) + off + long) % long;
    people.push({ ...path, outfit: CAST[k], start, speed });
    if (CAST[k].with === "child") people.push({ ...path, outfit: CHILD, start: (start - BEHIND + long) % long, speed });
  });
  return people;
}
