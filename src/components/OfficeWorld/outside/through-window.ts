import { Matrix4, Mesh, Sphere, Vector3, type Object3D } from "three";
import { WINDOW } from "@site/src/data/office-world";

const half = new Vector3((WINDOW.x1 - WINDOW.x0) / 2, (WINDOW.y1 - WINDOW.y0) / 2, 0.15);
const OPENING = new Sphere(new Vector3((WINDOW.x0 + WINDOW.x1) / 2, (WINDOW.y0 + WINDOW.y1) / 2, WINDOW.z), half.length());
const EVERYWHERE = new Sphere(new Vector3(), Infinity);

/** three asks a mesh for this sphere before it asks its geometry. */
type Bounded = Mesh & { boundingSphere?: Sphere };

/**
 * From the room, all of the outside is seen through one window. So for a viewer in the room its meshes take the
 * bounds of that opening, and every camera there, the reflections' too, skips them while it looks elsewhere.
 */
export class ThroughWindow {
  private readonly meshes: { mesh: Bounded; own: Sphere; opening: Sphere }[] = [];
  private inRoom = false;

  add(root: Object3D): void {
    root.updateWorldMatrix(true, true);
    root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const mesh: Bounded = o;
      let own = EVERYWHERE;
      if (mesh.frustumCulled) {
        if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
        own = mesh.geometry.boundingSphere ?? EVERYWHERE;
      }
      mesh.frustumCulled = true;
      const entry = { mesh, own, opening: OPENING.clone().applyMatrix4(new Matrix4().copy(mesh.matrixWorld).invert()) };
      this.meshes.push(entry);
      mesh.boundingSphere = this.inRoom ? entry.opening : own;
    });
  }

  /** `inRoom` only when the drone is in the room as well, because its lamp draws shadows from where it is. */
  update(inRoom: boolean): void {
    if (inRoom === this.inRoom) return;
    this.inRoom = inRoom;
    for (const { mesh, own, opening } of this.meshes) mesh.boundingSphere = inRoom ? opening : own;
  }
}
