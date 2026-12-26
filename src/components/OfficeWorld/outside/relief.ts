import type { Node } from "three/webgpu";
import { Fn, fract, float, floor, sin, smoothstep, vec2, vec3 } from "three/tsl";
import { hash2 } from "./rooms";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

/** Rings that drops make on standing water: xy is the slope of the water. One drop at a time in each cell. */
export const rings = Fn(([at, clock, rain]: [V2, F, F]) => {
  const slope = vec2(0).toVar();
  for (let k = 0; k < 2; k++) {
    const p = at.mul(k === 0 ? 13 : 19).add(k * 3.7).toVar();
    const cell = floor(p).toVar();
    const h = hash2(cell.add(k * 11)).toVar();
    const turn = clock.mul(h.mul(0.5).add(0.75)).add(h.mul(9)).toVar();
    const t = fract(turn).toVar();
    const again = floor(turn);
    const middle = vec2(hash2(cell.add(again)), hash2(cell.add(again.mul(1.7)).add(5))).mul(0.4).add(0.3);
    const off = fract(p).sub(middle).toVar();
    const d = off.length().add(1e-4).toVar();
    const wave = sin(d.sub(t.mul(0.42)).mul(62)).mul(smoothstep(0.1, 0.0, d.sub(t.mul(0.42)).abs()));
    const falls = smoothstep(0, 0.02, rain.sub(hash2(cell.add(again.mul(3.1)))));
    slope.addAssign(off.div(d).mul(wave).mul(float(1).sub(t)).mul(falls));
  }
  return slope;
});
