import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Euler,
  ExtrudeGeometry,
  LatheGeometry,
  MathUtils,
  Matrix4,
  Quaternion,
  Shape,
  Vector2,
  Vector3,
} from "three";

/** Builds one mesh out of many small shapes, so that a whole robot or room is one draw call. Millimetres. */

export type Rgb = readonly [number, number, number];
/** A part of the sheet of pictures, from its top left corner: x, y, width and height, 0 to 1. */
export type Region = readonly [number, number, number, number];
export type Paint = {
  /** Linear. */
  color: Rgb;
  rough: number;
  metal?: number;
  /** Light it gives off, times its colour. */
  glow?: number;
  /** Tells the shader what to draw on it; 0 is nothing. */
  kind?: number;
  picture?: Region;
};
export type Place = {
  at?: readonly [number, number, number];
  /** Radians about x, y and z. */
  turn?: readonly [number, number, number];
  size?: readonly [number, number, number];
};

/** A white spot at the lower right corner of the sheet, for whatever wears no picture. */
export const WHITE: Region = [0.996, 0.996, 0, 0];

const p = new Vector3();
const n = new Vector3();
const span = new Vector3();
const matrix = new Matrix4();
const turned = new Quaternion();
const euler = new Euler();

/** A box with round edges, around the origin. */
export function block(width: number, height: number, depth: number, round: number, steps = 3): BufferGeometry {
  const r = Math.min(round, width / 2, height / 2, depth / 2);
  const cuts = steps * 2 + 1;
  const g = new BoxGeometry(1, 1, 1, cuts, cuts, cuts);
  const position = g.getAttribute("position");
  const normal = g.getAttribute("normal");
  const half = [width / 2 - r, height / 2 - r, depth / 2 - r];
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    const at = p.toArray().map((c, axis) => {
      const step = Math.round((c + 0.5) * cuts);
      const low = step <= steps;
      n.setComponent(axis, Math.tan((((low ? step - steps : step - steps - 1) / steps) * Math.PI) / 4));
      return low ? -half[axis] : half[axis];
    });
    n.normalize();
    position.setXYZ(i, at[0] + n.x * r, at[1] + n.y * r, at[2] + n.z * r);
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}

/** A thin plate that lies flat, with round corners. */
export function plate(width: number, depth: number, corner: number, thick: number): BufferGeometry {
  const [x, y] = [width / 2 - corner, depth / 2 - corner];
  const outline = new Shape();
  outline.absarc(x, y, corner, 0, Math.PI / 2);
  outline.absarc(-x, y, corner, Math.PI / 2, Math.PI);
  outline.absarc(-x, -y, corner, Math.PI, Math.PI * 1.5);
  outline.absarc(x, -y, corner, Math.PI * 1.5, Math.PI * 2);
  const g = new ExtrudeGeometry(outline, { depth: thick, bevelEnabled: false, curveSegments: 8 });
  return g.translate(0, 0, -thick / 2).rotateX(Math.PI / 2);
}

/** Turns an outline of [radius, height] points about the y axis. The outline runs from the foot outward and up. */
export const turn = (outline: readonly (readonly [number, number])[], segments = 24): BufferGeometry =>
  new LatheGeometry(
    outline.map(([r, y]) => new Vector2(r, y)),
    segments,
  );

/** A disc or rod that stands on the origin, with a small bevel. */
export function drum(radius: number, height: number, bevel: number, segments = 24): BufferGeometry {
  const b = bevel * 0.3;
  return turn(
    [
      [0, 0],
      [radius - bevel, 0],
      [radius - b, b],
      [radius, bevel],
      [radius, height - bevel],
      [radius - b, height - b],
      [radius - bevel, height],
      [0, height],
    ],
    segments,
  );
}

export class Shapes {
  private readonly lists = {
    position: [] as number[],
    normal: [] as number[],
    uv: [] as number[],
    color: [] as number[],
    look: [] as number[],
    skinIndex: [] as number[],
    skinWeight: [] as number[],
  };
  private readonly index: number[] = [];
  /** The bone that the next shapes hang on. */
  bone = 0;

  add(shape: BufferGeometry, paint: Paint, { at = [0, 0, 0], turn: by = [0, 0, 0], size = [1, 1, 1] }: Place = {}): this {
    const { lists, index, bone } = this;
    const [position, normal, uv] = ["position", "normal", "uv"].map((name) => shape.getAttribute(name));
    const picture = paint.picture ?? WHITE;
    shape.computeBoundingBox();
    const box = shape.boundingBox;
    box?.getSize(span);
    const flat = shape.type === "PlaneGeometry" || shape.type === "CircleGeometry";
    matrix.compose(p.set(...at), turned.setFromEuler(euler.set(...by)), n.set(...size));
    const upright = new Matrix4().copy(matrix).invert().transpose();
    const first = lists.position.length / 3;
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      n.fromBufferAttribute(normal, i);
      let [u, v] = [uv?.getX(i) ?? 0, uv?.getY(i) ?? 0];
      if (box && !flat && paint.picture) [u, v] = around(p.sub(box.min).divide(span), n);
      lists.uv.push(picture[0] + picture[2] * u, 1 - picture[1] - picture[3] * (1 - v));
      p.fromBufferAttribute(position, i).applyMatrix4(matrix).multiplyScalar(0.001);
      n.transformDirection(upright);
      lists.position.push(p.x, p.y, p.z);
      lists.normal.push(n.x, n.y, n.z);
      lists.color.push(...paint.color);
      lists.look.push(paint.rough, paint.metal ?? 0, paint.glow ?? 0, paint.kind ?? 0);
      lists.skinIndex.push(bone, 0, 0, 0);
      lists.skinWeight.push(1, 0, 0, 0);
    }
    for (let i = 0; i < (shape.index?.count ?? position.count); i++) index.push(first + (shape.index?.getX(i) ?? i));
    shape.dispose();
    return this;
  }

  build(skinned: boolean): BufferGeometry {
    const { lists } = this;
    const g = new BufferGeometry();
    const put = (name: string, values: number[], size: number): void => {
      g.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
    };
    put("position", lists.position, 3);
    put("normal", lists.normal, 3);
    put("uv", lists.uv, 2);
    put("color", lists.color, 3);
    put("look", lists.look, 4);
    if (skinned) {
      g.setAttribute("skinIndex", new BufferAttribute(new Uint16Array(lists.skinIndex), 4));
      put("skinWeight", lists.skinWeight, 4);
    }
    g.setIndex(this.index);
    return g;
  }
}

/** Where a point of a box lies on a picture that runs along its longest side. Takes the point as shares of the box. */
function around(share: Vector3, normal: Vector3): [number, number] {
  const sides = [0, 1, 2].filter((axis) => Math.abs(normal.getComponent(axis)) < 0.7);
  const [a = 0, b = 1] = sides.sort((i, j) => span.getComponent(j) - span.getComponent(i));
  return [MathUtils.clamp(share.getComponent(a), 0, 1), MathUtils.clamp(share.getComponent(b), 0, 1)];
}

/** The colours of the robot on the bookshelf, design/office/next/parts/back_shelf.py. */
export const PAINT = {
  ceramic: { color: [0.78, 0.77, 0.74], rough: 0.24 },
  charcoal: { color: [0.045, 0.048, 0.052], rough: 0.5 },
  rubber: { color: [0.022, 0.023, 0.025], rough: 0.8 },
  cream: { color: [0.72, 0.64, 0.49], rough: 0.4 },
  mint: { color: [0.019, 0.539, 0.352], rough: 0.32 },
  terracotta: { color: [0.52, 0.135, 0.055], rough: 0.5 },
  steel: { color: [0.6, 0.6, 0.62], rough: 0.28, metal: 1 },
  brass: { color: [0.78, 0.5, 0.18], rough: 0.3, metal: 1 },
} as const satisfies Record<string, Paint>;
