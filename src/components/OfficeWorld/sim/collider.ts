import { Box3, Ray, Triangle, Vector3, type BufferGeometry } from "three";
import { MeshBVH } from "three-mesh-bvh";

/** Called per touched triangle, with the push direction. The body's position is already moved out. */
export type ContactHandler = (normal: Vector3) => void;

/** What stops the drone, the ball and the camera: a mesh, or plain shapes (blocks.ts). */
export type Solid = Pick<Collider, "restitution" | "resolve" | "cast" | "room">;

const box = new Box3();
const local = new Vector3();
const closest = new Vector3();
const push = new Vector3();
const scaled = new Triangle();
const ray = new Ray();
const nearest = { point: new Vector3(), distance: 0, faceIndex: 0 };

/** The room as one triangle mesh that spheres and squashed spheres can be pushed out of. */
export class Collider {
  private readonly bvh: MeshBVH;
  /** Share of the speed into the surface that a ball keeps after a bounce. */
  readonly restitution: number;

  constructor(geometry: BufferGeometry, restitution = 0.5) {
    this.restitution = restitution;
    this.bvh = new MeshBVH(geometry, { maxLeafTris: 8 });
  }

  /**
   * Moves `center` out of every triangle closer than `radius`. `squash` is the body's height over its
   * width: the drone is flat, so it fits through gaps that its full width would not.
   */
  resolve(center: Vector3, radius: number, onContact?: ContactHandler, squash = 1): boolean {
    let touched = false;
    const half = radius * squash;
    this.bvh.shapecast({
      intersectsBounds: (bounds) => {
        box.min.set(center.x - radius, center.y - half, center.z - radius);
        box.max.set(center.x + radius, center.y + half, center.z + radius);
        return bounds.intersectsBox(box);
      },
      intersectsTriangle: (tri) => {
        let target: Triangle = tri;
        local.copy(center);
        if (squash !== 1) {
          // Work in a space where the body is a sphere.
          scaled.copy(tri);
          scaled.a.y /= squash;
          scaled.b.y /= squash;
          scaled.c.y /= squash;
          local.y /= squash;
          target = scaled;
        }
        target.closestPointToPoint(local, closest);
        push.subVectors(local, closest);
        const distance = push.length();
        if (distance >= radius || distance < 1e-9) return false;
        push.multiplyScalar((radius - distance) / distance);
        push.y *= squash;
        center.add(push);
        touched = true;
        onContact?.(push.normalize());
        return false;
      },
    });
    return touched;
  }

  /** Distance to the first surface along a unit direction, or `far` when nothing is closer. */
  cast(origin: Vector3, direction: Vector3, far: number): number {
    ray.origin.copy(origin);
    ray.direction.copy(direction);
    // 2: DoubleSide. Shell faces point into the room, but props are seen from every side.
    const hit = this.bvh.raycastFirst(ray, 2, 0, far);
    return hit ? hit.distance : far;
  }

  /**
   * Metres from a point to the nearest surface, or `far` when nothing is closer. What is too thin to slow a flight
   * down is left out, unless `all` is asked for; a mesh does not tell them apart.
   */
  room(point: Vector3, far: number, _all = false): number {
    return Math.min(far, this.bvh.closestPointToPoint(point, nearest, 0, far)?.distance ?? far);
  }
}
