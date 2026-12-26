import { BufferAttribute, BufferGeometry, Color, Vector3 } from "three";
import { mirrored, twice } from "./facade-writer.ts";

/** The look of a shape in the row: its colour by day, and what it does at night. */
export type Look = {
  color: Color;
  /** Its own light at night, linear and as strong as the picture shows it. */
  glow?: Color;
  /** Light that lamps at its foot throw up its walls at night, 0 to 1. */
  wash?: number;
  /** 1: the light goes on and off, as an aircraft lamp. */
  blink?: number;
};

export type Point3 = readonly [x: number, y: number, z: number];

const NO_LIGHT = new Color(0, 0, 0);
const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const n = new Vector3();
const along = new Vector3();
const side = new Vector3();
const up = new Vector3();

/**
 * Gathers tubes, drums, balls and faces into one geometry for the landmarks of the row. It writes into typed arrays
 * with plain loops, because all of it runs once and cold, before the first picture.
 */
export class ShapeWriter {
  private corners = 0;
  private indices = 0;
  private position = new Float32Array(3 * 8192);
  private normal = new Int8Array(4 * 8192);
  private tone = new Uint8Array(4 * 8192);
  private glow = new Float32Array(4 * 8192);
  private index = new Uint32Array(3 * 8192);

  private widen(): void {
    this.position = twice(this.position);
    this.normal = twice(this.normal);
    this.tone = twice(this.tone);
    this.glow = twice(this.glow);
  }

  /** One corner with the normal `m`. Gives its number. */
  private corner(x: number, y: number, z: number, m: Vector3, look: Look): number {
    const at = this.corners++;
    if (at * 3 === this.position.length) this.widen();
    const { position, normal, tone, glow } = this;
    const { color } = look;
    const light = look.glow ?? NO_LIGHT;
    const four = at * 4;
    position[at * 3] = x;
    position[at * 3 + 1] = y;
    position[at * 3 + 2] = z;
    normal[four] = m.x * 127;
    normal[four + 1] = m.y * 127;
    normal[four + 2] = m.z * 127;
    tone[four] = Math.sqrt(color.r) * 255;
    tone[four + 1] = Math.sqrt(color.g) * 255;
    tone[four + 2] = Math.sqrt(color.b) * 255;
    tone[four + 3] = (look.wash ?? 0) * 255;
    glow[four] = light.r;
    glow[four + 1] = light.g;
    glow[four + 2] = light.b;
    glow[four + 3] = look.blink ?? 0;
    return at;
  }

  private triangle(i: number, j: number, k: number): void {
    if (this.indices === this.index.length) this.index = twice(this.index);
    this.index[this.indices++] = i;
    this.index[this.indices++] = j;
    this.index[this.indices++] = k;
  }

  /** Draws something by hand and gives what repeats it `x` and `z` metres away, which costs much less. */
  stamp(draw: () => void): (x: number, z: number) => void {
    const [c0, i0] = [this.corners, this.indices];
    draw();
    const [c1, i1] = [this.corners, this.indices];
    return (x, z) => {
      const move = this.corners - c0;
      while (this.position.length < (this.corners + c1 - c0) * 3) this.widen();
      while (this.index.length < this.indices + i1 - i0) this.index = twice(this.index);
      const { position, index, corners } = this;
      position.copyWithin(corners * 3, c0 * 3, c1 * 3);
      for (let i = corners; i < corners + c1 - c0; i++) {
        position[i * 3] += x;
        position[i * 3 + 2] += z;
      }
      this.normal.copyWithin(corners * 4, c0 * 4, c1 * 4);
      this.tone.copyWithin(corners * 4, c0 * 4, c1 * 4);
      this.glow.copyWithin(corners * 4, c0 * 4, c1 * 4);
      for (let i = i0; i < i1; i++) index[this.indices++] = index[i] + move;
      this.corners += c1 - c0;
    };
  }

  /** A flat face with three or four corners, counter-clockwise from outside. */
  face(corners: readonly Point3[], look: Look | readonly Look[]): void {
    const [p, q, r] = corners;
    a.set(p[0], p[1], p[2]);
    b.set(q[0], q[1], q[2]).sub(a);
    c.set(r[0], r[1], r[2]).sub(a);
    n.crossVectors(b, c).normalize();
    const first = this.corners;
    for (let i = 0; i < corners.length; i++) {
      const at = corners[i];
      this.corner(at[0], at[1], at[2], n, Array.isArray(look) ? (look as readonly Look[])[i] : (look as Look));
    }
    for (let i = 2; i < corners.length; i++) this.triangle(first, first + i - 1, first + i);
  }

  /** An upright box. */
  box(x: readonly [number, number], y: readonly [number, number], z: readonly [number, number], look: Look): void {
    const [[x0, x1], [y0, y1], [z0, z1]] = [x, y, z];
    this.face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], look);
    this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], look);
    this.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], look);
    this.face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], look);
    this.face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], look);
  }

  /** A round tube between two places, or a cone when the end has another radius. The end may have a look of its own. */
  rod(from: Point3, to: Point3, r0: number, look: Look, r1 = r0, sides = 5, end = look): void {
    along.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
    const steep = Math.abs(along.y) > 0.9;
    side.set(0, steep ? 0 : 1, steep ? 1 : 0).cross(along).normalize();
    up.crossVectors(along, side);
    const first = this.corners;
    for (let k = 0; k < 2; k++) {
      const p = k === 0 ? from : to;
      const r = k === 0 ? r0 : r1;
      for (let i = 0; i < sides; i++) {
        const t = (i / sides) * Math.PI * 2;
        n.set(0, 0, 0).addScaledVector(side, Math.cos(t)).addScaledVector(up, Math.sin(t));
        this.corner(p[0] + n.x * r, p[1] + n.y * r, p[2] + n.z * r, n, k === 0 ? look : end);
      }
    }
    for (let i = 0; i < sides; i++) {
      const k = (i + 1) % sides;
      this.triangle(first + i, first + k, first + sides + k);
      this.triangle(first + i, first + sides + k, first + sides + i);
    }
  }

  /** A tube through many places. */
  tube(points: readonly Point3[], r: number, look: Look, sides = 5): void {
    for (let i = 1; i < points.length; i++) this.rod(points[i - 1], points[i], r, look, r, sides);
  }

  /** An upright drum or cone with a lid. */
  drum(x: number, z: number, y0: number, y1: number, r0: number, r1: number, look: Look, sides = 12, lid = true): void {
    this.rod([x, y0, z], [x, y1, z], r0, look, r1, sides);
    if (!lid || r1 < 0.05) return;
    n.set(0, 1, 0);
    const middle = this.corner(x, y1, z, n, look);
    for (let i = 0; i < sides; i++) this.corner(x + Math.cos((i / sides) * Math.PI * 2) * r1, y1, z + Math.sin((i / sides) * Math.PI * 2) * r1, n, look);
    for (let i = 0; i < sides; i++) this.triangle(middle, middle + 1 + ((i + 1) % sides), middle + 1 + i);
  }

  ball(x: number, y: number, z: number, r: number, look: Look, around = 10, rows = 6): void {
    const first = this.corners;
    for (let j = 0; j <= rows; j++) {
      const t = (j / rows) * Math.PI;
      for (let i = 0; i < around; i++) {
        const p = (i / around) * Math.PI * 2;
        n.set(Math.sin(t) * Math.cos(p), Math.cos(t), Math.sin(t) * Math.sin(p));
        this.corner(x + n.x * r, y + n.y * r, z + n.z * r, n, look);
      }
    }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < around; i++) {
        const k = (i + 1) % around;
        const [high, low] = [first + j * around, first + (j + 1) * around];
        this.triangle(high + k, low + k, low + i);
        this.triangle(high + k, low + i, high + i);
      }
  }

  get triangles(): number {
    return this.indices / 3;
  }

  /** `mirror`: the upright line, as an x, on whose other side everything is to stand. */
  geometry(mirror?: number): BufferGeometry {
    const { corners } = this;
    const [position, normal, index] = [this.position.slice(0, corners * 3), this.normal.slice(0, corners * 4), this.index.slice(0, this.indices)];
    if (mirror !== undefined) mirrored(mirror, position, normal, index);
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(position, 3));
    g.setAttribute("normal", new BufferAttribute(normal, 4, true));
    g.setAttribute("tone", new BufferAttribute(this.tone.slice(0, corners * 4), 4, true));
    g.setAttribute("glow", new BufferAttribute(this.glow.slice(0, corners * 4), 4));
    g.setIndex(new BufferAttribute(index, 1));
    return g;
  }
}
