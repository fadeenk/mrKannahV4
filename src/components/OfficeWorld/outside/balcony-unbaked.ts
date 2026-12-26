import { DataTexture, DataUtils, HalfFloatType, Mesh, NearestFilter, NoColorSpace, RedFormat, Vector3, type Object3D } from "three";
import type { MeshStandardNodeMaterial, Node } from "three/webgpu";
import { float, floor, Fn, mix, normalWorld, positionWorld, smoothstep, step, texture, vec2, vec3 } from "three/tsl";
import { BakedSurface } from "../render/surfaces";
import { outdoorLight } from "./balcony-light";
import { SUN_SLANT } from "./house-shade";
import type { Levels } from "../render/levels";

type F = Node<"float">;
type V3 = Node<"vec3">;

/**
 * Stands in for the light maps of a balcony that comes straight from the modeller (`?preview=balcony`): the sun's
 * shadows of its furniture and plants, and the warm light that sunlit walls send back. A baked balcony never uses it.
 */

/** The balcony as the sun sees it, moved along the light to z = 0, metres. */
const VIEW = { x0: -0.75, x1: 3.45, y0: -1.55, y1: 2.85, size: 1400, from: -1 } as const;

export function isBaked(root: Object3D): boolean {
  let baked = false;
  root.traverse((o) => {
    baked ||= o instanceof Mesh && o.material instanceof BakedSurface;
  });
  return baked;
}

/** How far forward the first thing in the sun's way is, for each cell of the view. */
function sunPicture(root: Object3D): DataTexture {
  const { x0, x1, y0, y1, size, from } = VIEW;
  const depth = new Float32Array(size * size).fill(from);
  const [sx, sy] = [size / (x1 - x0), size / (y1 - y0)];
  const p = new Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const { name } = o.material as MeshStandardNodeMaterial;
    if (name.includes("Glass") || name.startsWith("glass:")) return;
    const at = o.geometry.getAttribute("position");
    const seen = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld);
      seen.set([(p.x - p.z * SUN_SLANT[0] - x0) * sx - 0.5, (p.y - p.z * SUN_SLANT[1] - y0) * sy - 0.5, p.z], i * 3);
    }
    const index = o.geometry.index?.array;
    const count = index?.length ?? at.count;
    for (let t = 0; t < count; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => (index ? index[t + k] : t + k) * 3);
      const [ax, ay, bx, by, cx, cy] = [seen[a], seen[a + 1], seen[b], seen[b + 1], seen[c], seen[c + 1]];
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-6) continue;
      const [c0, c1] = [Math.max(0, Math.ceil(Math.min(ax, bx, cx))), Math.min(size - 1, Math.floor(Math.max(ax, bx, cx)))];
      const [r0, r1] = [Math.max(0, Math.ceil(Math.min(ay, by, cy))), Math.min(size - 1, Math.floor(Math.max(ay, by, cy)))];
      for (let r = r0; r <= r1; r++)
        for (let q = c0; q <= c1; q++) {
          const v = ((q - ax) * (cy - ay) - (r - ay) * (cx - ax)) / area;
          const w = ((bx - ax) * (r - ay) - (by - ay) * (q - ax)) / area;
          if (v < 0 || w < 0 || v + w > 1) continue;
          const z = seen[a + 2] + (seen[b + 2] - seen[a + 2]) * v + (seen[c + 2] - seen[a + 2]) * w;
          if (z > depth[r * size + q]) depth[r * size + q] = z;
        }
    }
  });
  const t = new DataTexture(Uint16Array.from(depth, DataUtils.toHalfFloat), size, size, RedFormat, HalfFloatType);
  t.name = "BalconySun";
  t.colorSpace = NoColorSpace;
  t.magFilter = t.minFilter = NearestFilter;
  t.needsUpdate = true;
  return t;
}

export function unbakedLight(root: Object3D, levels: Levels): { light: V3; free: () => void } {
  const picture = sunPicture(root);
  const { x0, x1, y0, y1, size } = VIEW;
  const past = Fn(() => {
    const from = positionWorld.add(normalWorld.mul(0.006)).toVar();
    const spot = from.xy.sub(vec2(...SUN_SLANT).mul(from.z)).sub(vec2(x0, y0)).mul(vec2(size / (x1 - x0), size / (y1 - y0))).sub(0.5).toVar();
    const corner = floor(spot).toVar();
    const part = spot.sub(corner).toVar();
    const lit = (x: number, y: number): F => step(texture(picture, corner.add(vec2(x + 0.5, y + 0.5)).div(size)).level(float(0)).r, from.z.add(0.014));
    const sum = float(0).toVar();
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) sum.addAssign(mix(mix(lit(x, y), lit(x + 1, y), part.x), mix(lit(x, y + 1), lit(x + 1, y + 1), part.x), part.y));
    return sum.div(9);
  })();
  const back = vec3(0.4, 0.3, 0.2).mul(mix(float(0.42), 0.95, smoothstep(0.1, -0.8, normalWorld.y))).mul(levels.night.oneMinus());
  return { light: outdoorLight(levels, positionWorld, normalWorld, { sun: past, moon: float(1) }).add(back), free: () => picture.dispose() };
}
