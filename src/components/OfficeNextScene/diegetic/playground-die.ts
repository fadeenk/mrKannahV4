import { Mesh, Quaternion, Vector3, type Object3D } from "three";

export type Haunt = {
  value: number;
  title: string;
  teaser: string;
};

/** Original haunt teases, numbered by the die face (1-6). */
export const HAUNTS: readonly Haunt[] = [
  {
    value: 1,
    title: "The Floorboards Clear Their Throat",
    teaser: "Every creak sounds out your name, in alphabetical order.",
  },
  {
    value: 2,
    title: "The Conservatory Fogs Up",
    teaser: "Something inside the mist is doing the Charleston, badly.",
  },
  {
    value: 3,
    title: "The Attic Door Unlatches Itself",
    teaser: "It was locked from the inside, which raises one or two questions.",
  },
  {
    value: 4,
    title: "The Hallway Portrait Blinks First",
    teaser: "You lose the staring contest. It keeps the change.",
  },
  {
    value: 5,
    title: "The Chandelier Swings on a Windless Night",
    teaser: "It wants you to mind the dip, not the candles.",
  },
  {
    value: 6,
    title: "The Basement Stairs Multiply",
    teaser: "Count them going down. Count more coming up.",
  },
];

/** Tumble length in seconds; the card reveals its haunt when the die lands. */
export const ROLL_SECONDS = 1.15;

export type DieFace = { value: number; normal: Vector3 };

const UP = new Vector3(0, 1, 0);

/**
 * The premade die's pip layout, measured from its DiePips mesh: +Y shows 6 at rest and the
 * side faces sit at 18.4 degrees around Y. Used if the GLB geometry cannot be read.
 */
const FALLBACK_FACES: readonly DieFace[] = (
  [
    [1, [0, -1, 0]],
    [2, [0.3, 0, 0.9]],
    [3, [0.9, 0, -0.3]],
    [4, [-0.3, 0, -0.9]],
    [5, [-0.9, 0, 0.3]],
    [6, [0, 1, 0]],
  ] as const
).map(([value, normal]) => ({ value, normal: new Vector3(...normal).normalize() }));

function pipsMesh(die: Object3D): Mesh | null {
  let found: Mesh | null = null;
  die.traverse((o) => {
    if (found || !(o instanceof Mesh)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.some((m) => typeof m?.name === "string" && m.name.includes("DiePips"))) found = o;
  });
  return found;
}

/** Counts the pip discs on each cube face of DYN_die, so the rolled value can land face up. */
export function readDieFaces(die: Object3D): readonly DieFace[] {
  const mesh = pipsMesh(die);
  const geo = mesh?.geometry;
  const pos = geo?.getAttribute("position");
  const index = geo?.index;
  if (!pos || !index || pos.itemSize !== 3) return FALLBACK_FACES;

  const count = pos.count;
  const parent = new Int32Array(count);
  for (let i = 0; i < count; i++) parent[i] = i;
  const find = (i: number): number => {
    let root = i;
    while (parent[root] !== root) root = parent[root];
    while (parent[i] !== root) {
      const next = parent[i];
      parent[i] = root;
      i = next;
    }
    return root;
  };
  for (let t = 0; t < index.count; t += 3) {
    const a = find(index.getX(t));
    const b = find(index.getX(t + 1));
    const c = find(index.getX(t + 2));
    parent[b] = a;
    parent[find(c)] = a;
  }

  type Accum = { count: number; sx: number; sy: number; sz: number; nx: number; ny: number; nz: number };
  const comps = new Map<number, Accum>();
  for (let i = 0; i < count; i++) {
    const root = find(i);
    let c = comps.get(root);
    if (!c) {
      c = { count: 0, sx: 0, sy: 0, sz: 0, nx: 0, ny: 0, nz: 0 };
      comps.set(root, c);
    }
    c.count++;
    c.sx += pos.getX(i);
    c.sy += pos.getY(i);
    c.sz += pos.getZ(i);
  }
  for (let t = 0; t < index.count; t += 3) {
    const ia = index.getX(t);
    const ib = index.getX(t + 1);
    const ic = index.getX(t + 2);
    const c = comps.get(find(ia));
    if (!c) continue;
    const ax = pos.getX(ia);
    const ay = pos.getY(ia);
    const az = pos.getZ(ia);
    const ux = pos.getX(ib) - ax;
    const uy = pos.getY(ib) - ay;
    const uz = pos.getZ(ib) - az;
    const vx = pos.getX(ic) - ax;
    const vy = pos.getY(ic) - ay;
    const vz = pos.getZ(ic) - az;
    c.nx += uy * vz - uz * vy;
    c.ny += uz * vx - ux * vz;
    c.nz += ux * vy - uy * vx;
  }

  type Group = { normal: Vector3; pips: number };
  const groups: Group[] = [];
  for (const c of comps.values()) {
    if (c.count === 0) continue;
    const normal = new Vector3(c.nx, c.ny, c.nz);
    if (normal.lengthSq() < 1e-12) continue;
    normal.normalize();
    const centroid = new Vector3(c.sx / c.count, c.sy / c.count, c.sz / c.count);
    if (normal.dot(centroid) < 0) normal.negate();
    const group = groups.find((g) => g.normal.dot(normal) > 0.92);
    if (group) group.pips++;
    else groups.push({ normal, pips: 1 });
  }
  if (groups.length !== 6) return FALLBACK_FACES;
  const seen = new Set<number>();
  const faces: DieFace[] = [];
  for (const g of groups) {
    if (g.pips < 1 || g.pips > 6 || seen.has(g.pips)) return FALLBACK_FACES;
    seen.add(g.pips);
    faces.push({ value: g.pips, normal: g.normal.clone().normalize() });
  }
  return faces;
}

/** Orientation that puts `value` face up, turned `yaw` radians about the vertical. */
export function dieTargetQuaternion(faces: readonly DieFace[], value: number, yaw: number): Quaternion {
  const face = faces.find((f) => f.value === value) ?? faces[0];
  const n = face.normal;
  const align = new Quaternion();
  if (n.y > 0.999) {
    // Already top face up.
  } else if (n.y < -0.999) {
    align.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI);
  } else {
    const axis = new Vector3().crossVectors(n, UP).normalize();
    align.setFromAxisAngle(axis, Math.PI / 2);
  }
  const y = new Quaternion().setFromAxisAngle(UP, yaw);
  return y.multiply(align);
}
