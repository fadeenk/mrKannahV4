import { Box3, DoubleSide, Ray, Triangle, Vector3, type BufferGeometry } from "three";
import { MeshBVH } from "three-mesh-bvh";

export type ContactHandler = (normal: Vector3) => void;

export type Solid = Pick<Collider, "restitution" | "resolve" | "cast" | "room">;

const box = new Box3();
const local = new Vector3();
const closest = new Vector3();
const push = new Vector3();
const scaled = new Triangle();
const ray = new Ray();
const nearest = { point: new Vector3(), distance: 0, faceIndex: 0 };

export class Collider {
  private readonly bvh: MeshBVH;
  readonly restitution: number;

  constructor(geometry: BufferGeometry, restitution = 0.5) {
    this.restitution = restitution;
    this.bvh = new MeshBVH(geometry, { maxLeafTris: 8 });
  }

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

  cast(origin: Vector3, direction: Vector3, far: number): number {
    ray.origin.copy(origin);
    ray.direction.copy(direction);
    const hit = this.bvh.raycastFirst(ray, DoubleSide, 0, far);
    return hit ? hit.distance : far;
  }

  room(point: Vector3, far: number, _all = false): number {
    return Math.min(far, this.bvh.closestPointToPoint(point, nearest, 0, far)?.distance ?? far);
  }
}
