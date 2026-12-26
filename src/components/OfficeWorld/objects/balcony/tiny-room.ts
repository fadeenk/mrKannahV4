import { CapsuleGeometry, CatmullRomCurve3, CircleGeometry, ConeGeometry, Mesh, PlaneGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from "three";
import { attribute, texture, uv, vec3 } from "three/tsl";
import type { Levels } from "../../render/levels";
import { BENCH, DOOR, LAMP, ROOM } from "./tiny-door-plan.ts";
import { PICTURES, roomPictures } from "./tiny-room-art";
import { block, drum, PAINT, Shapes, turn, type Paint, type Region, type Rgb } from "./tiny-shapes.ts";
import { TinySurface } from "./tiny-surface";

/** Millimetres from the middle of the sill at the face of the window: x to the right, z to the deck. */
const mm = (x: number): number => Math.round((x - DOOR.x) * 1e5) / 100;
const X0 = mm(ROOM.x0);
const X1 = mm(ROOM.x1);
const HIGH = (ROOM.y1 - ROOM.y0) * 1000;
const Z0 = ROOM.z0 * 1000;
const Z1 = ROOM.z1 * 1000;
const WIDE = X1 - X0;
const DEEP = Z1 - Z0;
const MIDDLE = [(X0 + X1) / 2, (Z0 + Z1) / 2] as const;
/** The wallpaper repeats over this width. */
const PAPER = 171;
const RAIL = 36;
const TOP = BENCH.high * 1000;
const BENCH_X0 = mm(BENCH.x0);
const [BENCH_Z0, BENCH_Z1] = [BENCH.z0 * 1000, BENCH.z1 * 1000];

const print = (picture: Region, rough = 0.85, color: Rgb = [1, 1, 1]): Paint => ({ color, rough, picture });
const cut = ([x, y, w, h]: Region, wide: number, high: number): Region => [x, y, w * wide, h * high];
const WOOD = print(PICTURES.wood, 0.55);
const DARK_WOOD = print(PICTURES.wood, 0.5, [0.45, 0.36, 0.3]);
const TRIM: Paint = { color: [0.74, 0.68, 0.55], rough: 0.45 };
const PAPER_WHITE: Paint = { color: [0.8, 0.78, 0.7], rough: 0.8 };

function shell(s: Shapes): void {
  const high = HIGH / ((PAPER * PICTURES.wall[3]) / PICTURES.wall[2]);
  s.add(new PlaneGeometry(WIDE, HIGH), print(cut(PICTURES.wall, WIDE / PAPER, high)), { at: [MIDDLE[0], HIGH / 2, Z0] });
  s.add(new PlaneGeometry(DEEP, HIGH), print(cut(PICTURES.wall, DEEP / PAPER, high)), { at: [X0, HIGH / 2, MIDDLE[1]], turn: [0, Math.PI / 2, 0] });
  s.add(new PlaneGeometry(DEEP, HIGH), print(cut(PICTURES.wall, DEEP / PAPER, high)), { at: [X1, HIGH / 2, MIDDLE[1]], turn: [0, -Math.PI / 2, 0] });
  s.add(new PlaneGeometry(WIDE, DEEP), print(PICTURES.floor, 0.5), { at: [MIDDLE[0], 0, MIDDLE[1]], turn: [-Math.PI / 2, 0, 0] });
  s.add(new PlaneGeometry(WIDE, DEEP), TRIM, { at: [MIDDLE[0], HIGH, MIDDLE[1]], turn: [Math.PI / 2, 0, 0] });
  for (const z of [62, 128]) s.add(block(WIDE, 8, 9, 1, 1), DARK_WOOD, { at: [MIDDLE[0], HIGH - 4, z] });

  const lining = print(PICTURES.boards, 0.5);
  s.add(block(WIDE, RAIL, 2, 0.3, 1), lining, { at: [MIDDLE[0], RAIL / 2, Z0 + 1] });
  s.add(block(WIDE, 2.4, 4, 0.9), TRIM, { at: [MIDDLE[0], RAIL + 0.6, Z0 + 2] });
  s.add(block(WIDE, 5, 3.4, 0.8), TRIM, { at: [MIDDLE[0], 2.5, Z0 + 1.7] });
  for (const [x, side] of [[X0, 1], [X1, -1]] as const) {
    s.add(block(2, RAIL, DEEP, 0.3, 1), lining, { at: [x + side, RAIL / 2, MIDDLE[1]] });
    s.add(block(4, 2.4, DEEP, 0.9), TRIM, { at: [x + side * 2, RAIL + 0.6, MIDDLE[1]] });
    s.add(block(3.4, 5, DEEP, 0.8), TRIM, { at: [x + side * 1.7, 2.5, MIDDLE[1]] });
  }
  s.add(new PlaneGeometry(66, 56), print(PICTURES.rug, 0.95), { at: [-4, 0.35, 106], turn: [-Math.PI / 2, 0, Math.PI / 2] });
}

function backWall(s: Shapes): void {
  // The elder of the family, in a brass frame.
  const [x, y] = [27, 91];
  s.add(block(42, 52, 3, 1.4), PAINT.brass, { at: [x, y, Z0 + 1.6] });
  s.add(block(37, 47, 3, 0.8), DARK_WOOD, { at: [x, y, Z0 + 2.2] });
  s.add(new PlaneGeometry(33.5, 42.5), print(PICTURES.portrait, 0.45), { at: [x, y, Z0 + 3.8] });

  s.add(drum(10.5, 3, 0.8, 32), PAINT.charcoal, { at: [-7, 112, Z0], turn: [Math.PI / 2, 0, 0] });
  s.add(new CircleGeometry(9.1, 32), print(PICTURES.clock, 0.4), { at: [-7, 112, Z0 + 3.1] });

  // A shelf with books and a plant.
  s.add(block(52, 2.4, 14, 0.7), WOOD, { at: [-40, 70, Z0 + 7] });
  for (const at of [-60, -20]) s.add(block(2, 7, 9, 0.8), PAINT.brass, { at: [at, 66, Z0 + 5] });
  const covers: Rgb[] = [[0.5, 0.1, 0.05], [0.03, 0.2, 0.16], [0.6, 0.42, 0.14], [0.05, 0.1, 0.24], [0.62, 0.56, 0.42], [0.35, 0.07, 0.1]];
  let at = -63;
  covers.forEach((color, i) => {
    const [wide, high] = [3 + ((i * 7) % 3) * 0.7, 15 + ((i * 5) % 4) * 1.6];
    s.add(block(wide, high, 10, 0.6, 1), { color, rough: 0.6 }, { at: [at + wide / 2, 71.2 + high / 2, Z0 + 6.4] });
    s.add(block(wide + 0.1, 1, 10.1, 0.5, 1), PAINT.brass, { at: [at + wide / 2, 71.2 + high * 0.75, Z0 + 6.4] });
    at += wide + 0.35;
  });
  s.add(turn([[0, 0], [3.6, 0], [4.6, 7], [5, 7.4], [5, 8.6], [4.2, 8.6], [4, 7.6], [0, 7.6]], 20), PAINT.terracotta, { at: [-25, 71.2, Z0 + 7] });
  for (let i = 0; i < 11; i++) {
    const angle = i * 2.4;
    const lean = 0.25 + (i % 3) * 0.28;
    const long = 11 - (i % 3) * 1.6;
    s.add(new ConeGeometry(1.5, long, 6, 3), { color: [0.05, 0.24 + (i % 4) * 0.04, 0.08], rough: 0.55 }, {
      at: [-25 + Math.sin(angle) * Math.sin(lean) * long * 0.5, 78.4 + Math.cos(lean) * long * 0.5, Z0 + 7 + Math.cos(angle) * Math.sin(lean) * long * 0.5],
      turn: [Math.cos(angle) * lean, 0, -Math.sin(angle) * lean],
      size: [1, 1, 0.55],
    });
  }
}

/** Where it sleeps: a plate that charges it, with a lit ring. */
function dock(s: Shapes): void {
  const [x, z] = [-44, 52];
  s.add(drum(21, 2.4, 0.8, 40), PAINT.charcoal, { at: [x, 0, z] });
  s.add(new TorusGeometry(17.5, 0.7, 8, 48), { ...PAINT.mint, glow: 1.6 }, { at: [x, 2.4, z], turn: [Math.PI / 2, 0, 0] });
  s.add(block(13, 24, 5, 2), PAINT.ceramic, { at: [x, 14, Z0 + 6] });
  s.add(block(8, 3, 1, 0.5), { ...PAINT.mint, glow: 1.1 }, { at: [x, 20, Z0 + 8.6] });
}

function bench(s: Shapes): void {
  const x = (BENCH_X0 + X1) / 2;
  const deep = X1 - BENCH_X0;
  const [z, long] = [(BENCH_Z0 + BENCH_Z1) / 2, BENCH_Z1 - BENCH_Z0];
  s.add(block(deep, 3.4, long, 0.8), WOOD, { at: [x, TOP - 1.7, z] });
  s.add(block(deep - 4, 4, long - 5, 0.5, 1), DARK_WOOD, { at: [x + 1, TOP - 5.2, z] });
  for (const end of [BENCH_Z0 + 4, BENCH_Z1 - 4]) for (const side of [BENCH_X0 + 3.6, X1 - 5]) s.add(block(3.6, TOP - 5, 3.6, 0.7), WOOD, { at: [side, (TOP - 5) / 2, end] });
  // Two drawers with brass knobs, and a crate with spare wheels.
  s.add(block(18, 17, 26, 0.8), DARK_WOOD, { at: [x + 1, 15, BENCH_Z0 + 21] });
  for (const y of [11.4, 19.2]) {
    s.add(block(1, 6.6, 22, 0.4, 1), WOOD, { at: [BENCH_X0 + 2.9, y, BENCH_Z0 + 21] });
    s.add(new SphereGeometry(1, 12, 8), PAINT.brass, { at: [BENCH_X0 + 2, y, BENCH_Z0 + 21] });
  }
  s.add(block(16, 11, 22, 0.7), WOOD, { at: [x + 1, 5.6, BENCH_Z1 - 19] });
  s.add(block(13, 1, 19, 0.3, 1), PAINT.rubber, { at: [x + 1, 11, BENCH_Z1 - 19] });
  for (const [dx, dz, by] of [[-3, -5, 0.3], [1, 3, -0.2]] as const) {
    s.add(new TorusGeometry(5, 1.7, 10, 24), PAINT.rubber, { at: [x + dx, 13, BENCH_Z1 - 19 + dz], turn: [0.3, by + Math.PI / 2, 0] });
    s.add(drum(3.6, 1.6, 0.4, 18), PAINT.ceramic, { at: [x + dx, 13, BENCH_Z1 - 19 + dz], turn: [0, by, Math.PI / 2] });
  }
  onBench(s, x);
}

function onBench(s: Shapes, x: number): void {
  // A vice at the near corner.
  const near = BENCH_Z1 - 11;
  s.add(block(8, 3, 9, 0.8), PAINT.charcoal, { at: [BENCH_X0 + 6, TOP + 1.5, near] });
  s.add(block(3, 6, 9, 0.8), PAINT.charcoal, { at: [BENCH_X0 + 8.4, TOP + 4.6, near] });
  s.add(block(2.6, 5, 9, 0.7), PAINT.charcoal, { at: [BENCH_X0 + 3.2, TOP + 4.8, near] });
  s.add(new CapsuleGeometry(0.8, 9, 4, 10), PAINT.steel, { at: [BENCH_X0 + 1, TOP + 3.4, near], turn: [0, 0, Math.PI / 2] });
  s.add(new CapsuleGeometry(0.45, 7, 4, 8), PAINT.steel, { at: [BENCH_X0 - 3.6, TOP + 3.4, near] });

  // Its work: a model of the drone that knocks.
  const [dx, dy, dz] = [x - 0.5, TOP + 4.6, 134];
  s.add(drum(5, 2, 0.5, 20), DARK_WOOD, { at: [dx, TOP, dz] });
  s.add(drum(0.7, 3, 0.2, 8), PAINT.brass, { at: [dx, TOP + 1.6, dz] });
  s.add(block(6.6, 3.4, 9, 1.6), PAINT.ceramic, { at: [dx, dy, dz] });
  s.add(block(6.9, 0.5, 9.3, 1.6), { ...PAINT.mint, glow: 0.7 }, { at: [dx, dy - 0.2, dz] });
  s.add(block(4, 1.6, 1.4, 0.6), PAINT.charcoal, { at: [dx, dy + 0.2, dz + 4.3] });
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    s.add(new CapsuleGeometry(0.6, 6, 3, 8), PAINT.charcoal, { at: [dx + sx * 4.4, dy + 0.4, dz + sz * 4.4], turn: [Math.PI / 2, 0, (-sx * sz * Math.PI) / 4] });
    // One ring is still missing: it lies beside.
    if (sx < 0 && sz > 0) continue;
    s.add(new TorusGeometry(3.6, 0.45, 8, 22), PAINT.charcoal, { at: [dx + sx * 6.4, dy + 1, dz + sz * 6.4], turn: [Math.PI / 2, 0, 0] });
    s.add(block(6, 0.3, 1, 0.1, 1), PAINT.mint, { at: [dx + sx * 6.4, dy + 1.2, dz + sz * 6.4], turn: [0, sx + sz * 0.6, 0] });
  }
  s.add(new TorusGeometry(3.6, 0.45, 8, 22), PAINT.charcoal, { at: [BENCH_X0 + 5, TOP + 0.45, 151], turn: [Math.PI / 2, 0, 0] });
  s.add(block(6, 0.3, 1, 0.1, 1), PAINT.mint, { at: [BENCH_X0 + 11, TOP + 0.2, 153.5], turn: [0, 0.7, 0] });

  // A tin with screwdrivers, a gear and a cup.
  s.add(turn([[0, 0], [3.6, 0], [3.8, 0.4], [3.8, 8.6], [3.4, 8.6], [3.4, 1], [0, 1]], 22), PAINT.steel, { at: [62, TOP, 112] });
  ([[0.16, 0.1, PAINT.terracotta], [-0.18, 0.14, PAINT.mint], [0.05, -0.2, PAINT.brass]] as const).forEach(([lean, side, paint], i) => {
    s.add(new CapsuleGeometry(1.15, 5, 4, 10), paint, { at: [62 - lean * 14, TOP + 13.4, 112 + side * 14 + i * 0.4], turn: [side, 0, lean] });
    s.add(new CapsuleGeometry(0.4, 7, 3, 8), PAINT.steel, { at: [62 - lean * 6, TOP + 7, 112 + side * 6], turn: [side, 0, lean] });
  });
  const gear = [54, TOP + 0.9, 113] as const;
  s.add(drum(3.6, 1.6, 0.3, 24), PAINT.brass, { at: [gear[0], TOP, gear[2]] });
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2;
    s.add(block(1.3, 1.6, 1.5, 0.3, 1), PAINT.brass, { at: [gear[0] + Math.sin(angle) * 4, gear[1], gear[2] + Math.cos(angle) * 4], turn: [0, angle, 0] });
  }
  s.add(drum(1.2, 0.4, 0.1, 12), PAINT.rubber, { at: [gear[0], TOP + 1.45, gear[2]] });
}

/** What hangs over the bench: the plan of the drone, tools on pegs, and the lamp. */
function sideWall(s: Shapes): void {
  const wall = X1 - 0.4;
  const flat = [0, -Math.PI / 2, 0] as const;
  s.add(block(1.6, 34, 62, 0.6), print(PICTURES.pegs, 0.8), { at: [wall - 0.4, 62, 128] });
  const hangs = (z: number, y: number): readonly [number, number, number] => [wall - 2.4, y, z];
  // Spanner, hammer, saw.
  s.add(block(1, 17, 2.2, 0.5), PAINT.steel, { at: hangs(104, 62) });
  for (const [dy, open] of [[9.4, Math.PI / 2], [-9.4, -Math.PI / 2]]) s.add(new TorusGeometry(2.4, 1, 8, 18, 4.6), PAINT.steel, { at: hangs(104, 62 + dy), turn: [0, Math.PI / 2, open + 0.85] });
  s.add(new CapsuleGeometry(0.95, 17, 4, 10), WOOD, { at: hangs(117, 60) });
  s.add(block(3, 3.6, 10, 0.9), PAINT.charcoal, { at: hangs(117, 70) });
  s.add(block(0.6, 8, 19, 0.2, 1), PAINT.steel, { at: hangs(133, 65), turn: [0.12, 0, 0] });
  s.add(block(2, 8, 5.4, 1), PAINT.terracotta, { at: hangs(145.5, 66.4), turn: [0.12, 0, 0] });
  s.add(new TorusGeometry(4.2, 0.9, 8, 24), PAINT.rubber, { at: hangs(136, 53.4), turn: [0, Math.PI / 2, 0] });
  for (const z of [104, 117, 136, 145]) s.add(new SphereGeometry(0.8, 8, 6), PAINT.brass, { at: [wall - 1.8, 73, z] });

  s.add(new PlaneGeometry(40, 28.6), print(PICTURES.plan, 0.8), { at: [wall - 0.4, 101, 118], turn: flat });
  s.add(new PlaneGeometry(27, 19), print(PICTURES.plan, 0.8, [1, 0.86, 0.72]), { at: [wall - 0.4, 82, 62], turn: [0, -Math.PI / 2, 0.05] });
  for (const [y, z] of [[114, 100], [114, 136], [90, 50], [90.6, 74]]) s.add(new SphereGeometry(1, 10, 8), PAINT.terracotta, { at: [wall - 0.8, y, z] });

  // The lamp on its bracket. The light of the whole room starts in the globe.
  const [x, y, z] = [mm(LAMP[0]), (LAMP[1] - DOOR.sill) * 1000, LAMP[2] * 1000];
  s.add(drum(5, 2, 0.6, 20), PAINT.brass, { at: [X1, y + 10, z], turn: [0, 0, Math.PI / 2] });
  const way = new CatmullRomCurve3([new Vector3(X1 - 1, y + 10, z), new Vector3(x + 9, y + 16, z), new Vector3(x + 1.5, y + 16.5, z), new Vector3(x, y + 9, z)]);
  s.add(new TubeGeometry(way, 24, 0.95, 10), PAINT.brass);
  s.add(turn([[9.4, 3.2], [9.2, 4.4], [7, 7.6], [3, 9.6], [0, 10], [0, 9.2], [2.8, 8.8], [6.6, 6.9], [8.8, 4], [9.4, 3.2]], 32), { color: [0.035, 0.22, 0.175], rough: 0.25 }, { at: [x, y, z] });
  s.add(new SphereGeometry(5.6, 26, 18), { color: [1, 0.66, 0.34], rough: 0.4, glow: 1, kind: 1 }, { at: [x, y, z] });
}

/** By the door: a hook with an umbrella, for the rainy nights. */
function entrance(s: Shapes): void {
  const [x, z] = [X0 + 5, 118];
  s.add(block(2, 5, 26, 0.8), WOOD, { at: [X0 + 1.6, 84, z] });
  for (const dz of [-8, 8]) s.add(new CapsuleGeometry(0.8, 4, 4, 8), PAINT.brass, { at: [x, 84, z + dz], turn: [0, 0, 1.1] });
  s.add(turn([[0.3, 0], [1.6, 6], [2.8, 20], [2.2, 26], [0.8, 30]], 12), PAINT.terracotta, { at: [x + 1, 43, z - 8] });
  s.add(new TorusGeometry(3, 0.7, 8, 16, Math.PI), DARK_WOOD, { at: [x + 1, 83, z - 5], turn: [0, Math.PI / 2, 0] });
  s.add(new CapsuleGeometry(0.6, 12, 3, 8), DARK_WOOD, { at: [x + 1, 77, z - 8] });
}

/** Everything behind the tiny door that stands still, as one mesh, and the function that frees it. */
export function makeTinyRoom(levels: Levels): { mesh: Mesh; dispose: () => void } {
  const s = new Shapes();
  shell(s);
  backWall(s);
  dock(s);
  bench(s);
  sideWall(s);
  entrance(s);
  s.add(block(18, 0.6, 9, 0.3, 1), PAPER_WHITE, { at: [BENCH_X0 + 12, TOP + 0.3, 159], turn: [0, 0.35, 0] });
  const geometry = s.build(false);
  const sheet = roomPictures();
  const m = new TinySurface(levels, "room");
  m.name = "TinyRoom";
  const color = vec3(attribute<"vec3">("color", "vec3")).mul(texture(sheet, uv()).rgb);
  const look = attribute<"vec4">("look", "vec4");
  m.colorNode = color;
  m.roughnessNode = look.x;
  m.metalnessNode = look.y;
  // The globe is far brighter than anything it lights.
  m.emissiveNode = color.mul(look.z).mul(look.w.mul(5.5).add(1.4));
  const mesh = new Mesh(geometry, m);
  mesh.name = "TinyRoom";
  mesh.position.set(DOOR.x, DOOR.sill, 0);
  mesh.receiveShadow = true;
  return {
    mesh,
    dispose: () => {
      mesh.removeFromParent();
      geometry.dispose();
      m.dispose();
      sheet.dispose();
    },
  };
}
