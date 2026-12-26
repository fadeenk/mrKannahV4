import { BufferAttribute, BufferGeometry } from "three";
import { AIRSPACE } from "../../../data/office-world.ts";
import { OPEN_AIR } from "./sites.ts";

/** Metres around the air whose surfaces a drone at its edge can still touch. */
const ROOM = 0.3;
const boxes = [...AIRSPACE.slice(2), ...OPEN_AIR].map(({ min, max }) => ({ min: min.map((v) => v - ROOM), max: max.map((v) => v + ROOM) }));

/** The triangles that the drone can touch from the air outside, for a Collider. `soft` names the vertices of leaves and cloth, which give way. */
export function reachable(geometry: BufferGeometry, soft?: (vertex: number) => boolean): BufferGeometry {
  const at = geometry.getAttribute("position");
  const count = geometry.index?.count ?? at.count;
  const points: number[] = [];
  const corner = (i: number): number => geometry.index?.getX(i) ?? i;
  for (let i = 0; i < count; i += 3) {
    const a = corner(i);
    if (soft?.(a)) continue;
    const b = corner(i + 1);
    const c = corner(i + 2);
    const ax = at.getX(a);
    const ay = at.getY(a);
    const az = at.getZ(a);
    const bx = at.getX(b);
    const by = at.getY(b);
    const bz = at.getZ(b);
    const cx = at.getX(c);
    const cy = at.getY(c);
    const cz = at.getZ(c);
    for (const { min, max } of boxes) {
      if (Math.min(ax, bx, cx) >= max[0] || Math.max(ax, bx, cx) <= min[0]) continue;
      if (Math.min(ay, by, cy) >= max[1] || Math.max(ay, by, cy) <= min[1]) continue;
      if (Math.min(az, bz, cz) >= max[2] || Math.max(az, bz, cz) <= min[2]) continue;
      points.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      break;
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  g.setIndex(Array.from({ length: points.length / 3 }, (_, i) => i));
  return g;
}
