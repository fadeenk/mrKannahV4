import { BufferAttribute, BufferGeometry, Color } from "three";

/** What a face of the city is made of. The city's material reads it for each pixel. */
export const KIND = { wall: 0, roof: 1 } as const;
export type Kind = (typeof KIND)[keyof typeof KIND];

/** How the windows of a facade look. */
export type Facade = {
  /** Metres from one window to the next, and from floor to floor. */
  bay: number;
  floor: number;
  /** The pane in its cell: left, right, bottom, top, 0 to 1. */
  pane: readonly [number, number, number, number];
  /** Channel of the room picture: 0 homes, 1 offices, 2 late. */
  rooms: 0 | 1 | 2;
  /** 0 a wall with holes, 1 a skin of glass. */
  glass: number;
};

export type Paint = {
  kind: Kind;
  color: Color;
  /**
   * How a lamp behaves: 0 steady, 0.5 on and off, 1 a slow pulse. A wall: 0 has shops on its lowest floor, above 0
   * has none, and in the row of landmarks it is how strongly lamps light the wall from below. A roof: 0 carries lamps on the grid of ROOF_LAMPS, 0.7 none, 1 none and rows of tiles.
   */
  extra?: number;
  facade?: Facade;
  /** 0 to 1, different for each house. */
  seed?: number;
  /** Height of the house, metres above the street. */
  top?: number;
};

const BLANK = [0, 0, 0, 0] as const;

/** Lamps on flat roofs stand on a grid, where the material draws their pools: metres, and one cell in three. */
export const ROOF_LAMPS = { gap: 8, one: 3, high: 2.1 } as const;

/** Steps in a seed: the shader rounds to them, because a varying is not the same number on every pixel of a face. */
export const SEEDS = 1024;

/** Gathers plain boxes, drums and quads into one geometry with what the city's material needs at each corner. */
export class BlockWriter {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly cell: number[] = [];
  private readonly pane: number[] = [];
  private readonly tone: number[] = [];
  private readonly info: number[] = [];
  private readonly index: number[] = [];

  /**
   * Four corners, counter-clockwise from outside. `cells` is how many windows fit across and up: the numbers of two
   * corners, or of all four where the top edge is not level.
   */
  quad(corners: readonly number[], n: readonly [number, number, number], paint: Paint, cells: readonly number[] = BLANK): void {
    const first = this.position.length / 3;
    const { kind, color, extra = 0, facade, seed = 0, top = 0 } = paint;
    const pane = facade?.pane ?? BLANK;
    const [u0, v0, u1, v1] = cells;
    const uv = cells.length === 8 ? cells : [u0, v0, u1, v0, u1, v1, u0, v1];
    for (let i = 0; i < 4; i++) {
      this.position.push(corners[i * 3], corners[i * 3 + 1], corners[i * 3 + 2]);
      this.normal.push(n[0] * 127, n[1] * 127, n[2] * 127, 0);
      this.cell.push(uv[i * 2], uv[i * 2 + 1]);
      this.pane.push(pane[0] * 255, pane[1] * 255, pane[2] * 255, pane[3] * 255);
      this.tone.push(Math.sqrt(color.r) * 255, Math.sqrt(color.g) * 255, Math.sqrt(color.b) * 255, extra * 255);
      this.info.push(kind + (facade ? facade.rooms * 0.25 : 0), Math.floor(seed * SEEDS) / SEEDS, top, facade?.glass ?? 0);
    }
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  /** An upright box; `lid` paints its top, null leaves the top out. Windows are fitted to whole numbers. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, side: Paint, lid: Paint | null, street = y0): void {
    const { facade } = side;
    const across = (length: number): number => (facade ? Math.max(1, Math.round(length / facade.bay)) : 0);
    const v0 = facade ? Math.round((y0 - street) / facade.floor) : 0;
    const v1 = facade ? v0 + Math.max(1, Math.round((y1 - y0) / facade.floor)) : 0;
    const [w, d] = [across(x1 - x0), across(z1 - z0)];
    this.quad([x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0], [0, 0, -1], side, [0, v0, w, v1]);
    this.quad([x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1], [0, 0, 1], side, [40, v0, 40 + w, v1]);
    this.quad([x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0], [-1, 0, 0], side, [80, v0, 80 + d, v1]);
    this.quad([x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1], [1, 0, 0], side, [120, v0, 120 + d, v1]);
    if (lid) this.quad([x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0], [0, 1, 0], lid);
  }

  /** A drum or a cone about an upright line; `r1` is its radius at the top. */
  drum(x: number, z: number, y0: number, y1: number, r0: number, r1: number, sides: number, paint: Paint): void {
    const slope = (r0 - r1) / Math.max(0.01, y1 - y0);
    const long = Math.hypot(1, slope);
    for (let i = 0; i < sides; i++) {
      const [a, b] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
      const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
      const m = (a + b) / 2;
      this.quad(
        [x + cb * r0, y0, z + sb * r0, x + ca * r0, y0, z + sa * r0, x + ca * r1, y1, z + sa * r1, x + cb * r1, y1, z + sb * r1],
        [Math.cos(m) / long, slope / long, Math.sin(m) / long],
        paint,
      );
    }
    if (r1 > 0.02) {
      for (let i = 1; i < sides - 1; i += 2) {
        const p = (k: number): number[] => [x + Math.cos((k / sides) * Math.PI * 2) * r1, y1, z + Math.sin((k / sides) * Math.PI * 2) * r1];
        this.quad([...p(0), ...p(Math.min(i + 2, sides)), ...p(i + 1), ...p(i)], [0, 1, 0], paint);
      }
    }
  }

  /** The crown of a tree: a lumpy ball with round shading. */
  crown(x: number, y: number, z: number, r: number, tall: number, paint: Paint, lump: () => number): void {
    const [around, rows] = [8, 5];
    const ring: number[][] = [];
    const [turn, ax, az] = [lump() * 6.3, 0.75 + lump() * 0.5, 0.75 + lump() * 0.5];
    for (let j = 0; j <= rows; j++) {
      const t = (j / rows) * Math.PI;
      const row: number[] = [];
      for (let i = 0; i < around; i++) {
        const a = turn + (i / around) * Math.PI * 2 + j * 0.35;
        const bump = j === 0 || j === rows ? 1 : 0.78 + lump() * 0.44;
        const wide = Math.sin(t) * (0.86 + 0.3 * Math.cos(t * 0.8 + 0.9));
        row.push(Math.cos(a) * wide * r * ax * bump, (1 - Math.cos(t)) * 0.5 * tall, Math.sin(a) * wide * r * az * bump);
      }
      ring.push(row);
    }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < around; i++) {
        const k = (i + 1) % around;
        const of = (row: number, c: number): number[] => ring[row].slice(c * 3, c * 3 + 3);
        const four = [of(j, k), of(j, i), of(j + 1, i), of(j + 1, k)];
        const first = this.position.length / 3;
        this.quad(four.flatMap(([px, py, pz]) => [x + px, y + py, z + pz]), [0, 1, 0], paint);
        four.forEach(([px, py, pz], c) => {
          const n = [px / r, (py / tall - 0.5) * 1.7, pz / r];
          const l = Math.hypot(...n) || 1;
          for (let q = 0; q < 3; q++) this.normal[(first + c) * 4 + q] = (n[q] / l) * 127;
        });
      }
  }

  get triangles(): number {
    return this.index.length / 3;
  }

  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute("normal", new BufferAttribute(new Int8Array(this.normal), 4, true));
    g.setAttribute("cell", new BufferAttribute(new Float32Array(this.cell), 2));
    g.setAttribute("pane", new BufferAttribute(new Uint8Array(this.pane), 4, true));
    g.setAttribute("tone", new BufferAttribute(new Uint8Array(this.tone), 4, true));
    g.setAttribute("info", new BufferAttribute(new Float32Array(this.info), 4));
    g.setIndex(this.index);
    return g;
  }
}
