import { Mesh, Quaternion, Vector3, type Object3D } from "three";

export type Haunt = {
  /** Haunt number in the 2nd Edition rulebook. */
  number: number;
  name: string;
  /** One-sentence premise in our own words; sources are listed in HAUNTS.md. */
  premise: string;
};

/** Second-edition Betrayal at House on the Hill haunts, shown at random after each roll. */
export const HAUNTS: readonly Haunt[] = [
  {
    number: 1,
    name: "The Mummy Walks",
    premise:
      "An ancient mummy claws out of a hidden sarcophagus to reclaim his lost bride, and every explorer in his way is fair game.",
  },
  {
    number: 2,
    name: "The Séance",
    premise:
      "A restless ghost speaks through the spirit board and demands that its bones be buried before the traitor claims it for revenge.",
  },
  {
    number: 4,
    name: "The Web of Destiny",
    premise:
      "A giant spider stalks the house and plants its eggs in the explorers, who must destroy the nest before it hatches.",
  },
  {
    number: 5,
    name: "I Was a Teenage Lycanthrope",
    premise:
      "One explorer turns into a werewolf under the full moon, and every wound it inflicts risks spreading the curse.",
  },
  {
    number: 6,
    name: "The Floating Eye",
    premise:
      "An alien ship descends and a giant floating eye bends the explorers' minds so they will serve its masters.",
  },
  {
    number: 8,
    name: "Wail of the Banshee",
    premise:
      "A silver-robed banshee drifts through the walls, and her wail drains the life from anyone caught in her path.",
  },
  {
    number: 9,
    name: "The Dance of Death",
    premise:
      "A phantom fiddler makes every clock in the house strike midnight and compels the explorers to dance until they drop.",
  },
  {
    number: 10,
    name: "Family Gathering",
    premise:
      "The madman's reanimated family heaves itself up through the floorboards to adopt the explorers as its newest children.",
  },
  {
    number: 11,
    name: "Let Them In",
    premise:
      "Specters gather in the mist outside the windows, and the traitor is eager to throw the house open and invite them in.",
  },
  {
    number: 12,
    name: "Fleshwalkers",
    premise:
      "Every explorer is hunted by an evil twin with the same face and the same memories, and only one of each pair can survive.",
  },
  {
    number: 13,
    name: "Perchance to Dream",
    premise:
      "The explorers fall asleep and a nightmare takes control of their dreams, setting monsters loose to escape into the waking world.",
  },
  {
    number: 14,
    name: "The Stars Are Right",
    premise:
      "Cultists gather in the Pentagram Chamber to offer sacrifices and summon a dark god into the house.",
  },
  {
    number: 15,
    name: "Here There Be Dragons",
    premise:
      "A child's drawing of a dragon comes to life, and a fire-breathing dragon rampages through the house while the explorers try to bring it down.",
  },
  {
    number: 20,
    name: "Ghost Bride",
    premise:
      "A ghost bride in white lace glides through the walls, searching for a groom to join her in death.",
  },
  {
    number: 23,
    name: "Tentacled Horror",
    premise:
      "Suckered tentacles coil through the rooms and drag the explorers away one by one, growing stronger as the haunt goes on.",
  },
  {
    number: 30,
    name: "Tomb of Dracula",
    premise:
      "A pale girl leads the explorers to Dracula's tomb, where the count wakes thirsty and turns his victims into vampires.",
  },
  {
    number: 37,
    name: "Checkmate",
    premise:
      "Uncle Ebenezer's ghost challenges the explorers to a chess match against Death himself, and Death is not above cheating.",
  },
  {
    number: 45,
    name: "Tick, Tick, Tick",
    premise:
      "Every explorer wakes with a time bomb strapped to them, while the traitor sits calmly building an even bigger one.",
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
