import { Mesh, Plane, Sphere, Vector3, type Object3D } from "three";
import { WINDOW } from "@site/src/data/office-world";

/** Corners of the glass, in order around it. */
const CORNERS = [
  [WINDOW.x0, WINDOW.y0],
  [WINDOW.x1, WINDOW.y0],
  [WINDOW.x1, WINDOW.y1],
  [WINDOW.x0, WINDOW.y1],
].map(([x, y]) => new Vector3(x, y, WINDOW.z));
const MIDDLE = CORNERS.reduce((sum, corner) => sum.add(corner), new Vector3()).divideScalar(CORNERS.length);
/** Bounds that no camera sees. */
const NOWHERE = new Sphere(new Vector3(), -Infinity);

/** three asks a mesh for this sphere before it asks its geometry. */
type Bounded = Mesh & { boundingSphere?: Sphere };

/** For a viewer outdoors, leaves out what stands in the room and does not show through its window. */
export class IntoWindow {
  private readonly meshes: { mesh: Bounded; at: Sphere }[] = [];
  private readonly sides = CORNERS.map(() => new Plane());
  private hides = false;

  /** Takes the meshes of a tree that stand still in the room; what can move always shows. */
  add(root: Object3D): void {
    root.updateWorldMatrix(true, true);
    const take = (o: Object3D): void => {
      if (o.name.startsWith("DYN_")) return;
      if (o instanceof Mesh) {
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const own = o.geometry.boundingSphere;
        if (own) this.meshes.push({ mesh: o, at: own.clone().applyMatrix4(o.matrixWorld) });
      }
      o.children.forEach(take);
    };
    take(root);
  }

  update(eye: Vector3): void {
    if (eye.z <= WINDOW.z) {
      this.showAll();
      return;
    }
    this.hides = true;
    this.sides.forEach((side, i) => {
      side.setFromCoplanarPoints(eye, CORNERS[i], CORNERS[(i + 1) % CORNERS.length]);
      if (side.distanceToPoint(MIDDLE) < 0) side.negate();
    });
    for (const { mesh, at } of this.meshes) {
      const shows = this.sides.every((side) => side.distanceToPoint(at.center) > -at.radius);
      mesh.boundingSphere = shows ? undefined : NOWHERE;
    }
  }

  /** The reflections of the room are taken from its middle. */
  showAll(): void {
    if (!this.hides) return;
    this.hides = false;
    for (const { mesh } of this.meshes) mesh.boundingSphere = undefined;
  }
}
