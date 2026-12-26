import { BufferAttribute, BufferGeometry, type Color } from "three";
import { STYLE_NAMES, type StyleName } from "./towers-styles.ts";

export type Paint = {
  style: StyleName;
  /** The wall by day. */
  color: Color;
  /** Light at night, linear: of the lamps at the foot of a wall, or of the thing itself when it is a sign or a line. */
  flood?: Color;
  /** 0 to 1, different for each house. A sign takes its shape from it. */
  seed?: number;
  /** Air that a tower far behind the row has more before it, 0 to 1. */
  haze?: number;
  /** How far the storey above stands out and throws its shadow on this one, metres. */
  under?: number;
  /** It hangs before a wall and wins against it in depth. */
  hangs?: boolean;
};

/** Strongest light that a face can carry. The material multiplies by it. */
export const FLOOD_MOST = 6;
/** The widest ledge that throws a shadow, metres. */
export const LEDGE_MOST = 3;

export type Footprint = { corners: readonly (readonly [x: number, z: number])[]; high: number };

type Three = readonly [number, number, number];

const STYLE_AT = new Map(STYLE_NAMES.map((name, i) => [name, i]));
/** 0 to 1 as a byte, finer where it is dark. */
const byte = (v: number): number => Math.round(Math.sqrt(Math.max(0, Math.min(1, v))) * 255);
const PLAIN_LAMPS = [0, 9, 0, 9, 9, 0, 9, 0];

/** The same array with twice the room. */
export function twice<T extends Float32Array | Int16Array | Int8Array | Uint8Array | Uint32Array>(old: T): T {
  const more = new (old.constructor as new (size: number) => T)(old.length * 2);
  more.set(old as ArrayLike<number>);
  return more;
}

/** Puts everything on the other side of the upright plane at x = `mirror`, and turns the faces to look out again. */
export function mirrored(mirror: number, position: Float32Array, normal: Int16Array | Int8Array, index: Uint32Array): void {
  for (let i = 0; i < position.length; i += 3) position[i] = 2 * mirror - position[i];
  for (let i = 0; i < normal.length; i += 4) normal[i] = -normal[i];
  for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
}

/**
 * Gathers the faces of the towers into one geometry, with what their material needs at each corner. It fills typed
 * arrays with plain loops, because all of it runs once and cold, before the first picture.
 */
export class FacadeWriter {
  private quads = 0;
  private position = new Float32Array(3072 * 12);
  private normal = new Int16Array(3072 * 16);
  private cell = new Float32Array(3072 * 8);
  private lamps = new Float32Array(3072 * 8);
  private tone = new Uint8Array(3072 * 16);
  private flood = new Uint8Array(3072 * 16);
  private kind = new Uint8Array(3072 * 16);
  /** What stands where, for the shadows between the towers and for the tests. */
  readonly standing: Footprint[] = [];

  /**
   * Four corners, counter-clockwise from outside. `cells`: windows across and up at each corner. `lamps`: metres over
   * the lamps at the foot of the wall and under those at its eaves, at each corner.
   */
  quad(corners: readonly number[], normals: Three | readonly Three[], paint: Paint, cells: readonly number[], lamps: readonly number[] = PLAIN_LAMPS): void {
    if (this.quads * 12 === this.position.length) {
      this.position = twice(this.position);
      this.normal = twice(this.normal);
      this.cell = twice(this.cell);
      this.lamps = twice(this.lamps);
      this.tone = twice(this.tone);
      this.flood = twice(this.flood);
      this.kind = twice(this.kind);
    }
    const { position, normal, cell, lamps: lamp, tone, flood, kind } = this;
    const { color, flood: light } = paint;
    const one = typeof normals[0] === "number" ? (normals as Three) : undefined;
    const first = this.quads++ * 4;
    const four = first * 4;
    tone[four] = byte(color.r);
    tone[four + 1] = byte(color.g);
    tone[four + 2] = byte(color.b);
    tone[four + 3] = Math.round((paint.haze ?? 0) * 255);
    if (light) {
      flood[four] = byte(light.r / FLOOD_MOST);
      flood[four + 1] = byte(light.g / FLOOD_MOST);
      flood[four + 2] = byte(light.b / FLOOD_MOST);
    }
    flood[four + 3] = Math.round(Math.min(1, (paint.under ?? 0) / LEDGE_MOST) * 255);
    kind[four] = STYLE_AT.get(paint.style)!;
    kind[four + 1] = Math.floor((paint.seed ?? 0) * 255);
    kind[four + 2] = paint.hangs ? 255 : 0;
    for (let i = 1; i < 4; i++)
      for (let k = 0; k < 4; k++) {
        tone[four + i * 4 + k] = tone[four + k];
        flood[four + i * 4 + k] = flood[four + k];
        kind[four + i * 4 + k] = kind[four + k];
      }
    for (let i = 0; i < 4; i++) {
      const n = one ?? (normals as readonly Three[])[i];
      normal[four + i * 4] = Math.round(n[0] * 32767);
      normal[four + i * 4 + 1] = Math.round(n[1] * 32767);
      normal[four + i * 4 + 2] = Math.round(n[2] * 32767);
    }
    for (let i = 0; i < 12; i++) position[first * 3 + i] = corners[i];
    for (let i = 0; i < 8; i++) {
      cell[first * 2 + i] = cells[i];
      lamp[first * 2 + i] = lamps[i];
    }
  }

  stand(corners: Footprint["corners"], high: number): void {
    this.standing.push({ corners, high });
  }

  get triangles(): number {
    return this.quads * 2;
  }

  /** `mirror`: the upright line, as an x, on whose other side everything is to stand. */
  geometry(mirror?: number): BufferGeometry {
    const corners = this.quads * 4;
    const [position, normal] = [this.position.slice(0, corners * 3), this.normal.slice(0, corners * 4)];
    const index = new Uint32Array(this.quads * 6);
    for (let q = 0, i = 0; q < corners; q += 4) {
      index[i++] = q;
      index[i++] = q + 1;
      index[i++] = q + 2;
      index[i++] = q;
      index[i++] = q + 2;
      index[i++] = q + 3;
    }
    if (mirror !== undefined) mirrored(mirror, position, normal, index);
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(position, 3));
    g.setAttribute("normal", new BufferAttribute(normal, 4, true));
    g.setAttribute("cell", new BufferAttribute(this.cell.slice(0, corners * 2), 2));
    g.setAttribute("lamps", new BufferAttribute(this.lamps.slice(0, corners * 2), 2));
    g.setAttribute("tone", new BufferAttribute(this.tone.slice(0, corners * 4), 4, true));
    g.setAttribute("flood", new BufferAttribute(this.flood.slice(0, corners * 4), 4, true));
    g.setAttribute("kind", new BufferAttribute(this.kind.slice(0, corners * 4), 4, true));
    g.setIndex(new BufferAttribute(index, 1));
    return g;
  }
}
