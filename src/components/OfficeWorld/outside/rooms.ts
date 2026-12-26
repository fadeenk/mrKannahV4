import type { Node } from "three/webgpu";
import { clamp, dot, float, floor, Fn, fract, max, min, mix, sin, smoothstep, step, vec2, vec3 } from "three/tsl";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

export const hash2 = (p: V2): F => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));

/**
 * Share of a pixel `width` cells wide that falls between `from` and `to` of a repeating cell. It is an average, not
 * a test, so rows of windows stay quiet when they get smaller than a pixel.
 */
export const covered = (at: F, from: F, to: F, width: F): F => {
  const open = to.sub(from);
  const upTo = (t: F): F => floor(t).mul(open).add(clamp(fract(t).sub(from), 0, open));
  const half = width.mul(0.5);
  return upTo(at.add(half)).sub(upTo(at.sub(half))).div(width);
};

/**
 * A lit room behind a pane, drawn without geometry: the view ray goes on through the pane into a box and lands on
 * its walls, floor or ceiling. `at` is where the ray enters, 0 to 1 across and up the room; `ray` is its direction
 * in rooms (x along the wall, y up, z inward); `one` and `two` differ from room to room. Averages about 1.
 */
export const roomBehind = Fn(([at, ray, one, two]: [V2, V3, F, F]) => {
  const safe = ray.add(vec3(1e-4, 1e-4, 1e-3)).toVar();
  const ahead = step(vec2(0), safe.xy);
  const sides = ahead.sub(at).div(safe.xy).toVar();
  const back = float(1).div(max(safe.z, 0.02));
  const reach = min(back, min(sides.x, sides.y)).toVar();
  const hit = vec3(at, 0).add(safe.mul(reach)).toVar();

  const onBack = step(back.sub(1e-3), reach);
  const onLevel = float(1).sub(onBack).mul(step(sides.y.sub(1e-3), reach));
  const up = step(0, safe.y);

  // The lamp hangs in the middle, or stands low beside a wall.
  const low = step(0.62, two);
  const lampAt = mix(vec3(0.5, 0.86, 0.5), vec3(one.mul(0.6).add(0.2), 0.42, 0.72), low);
  const to = hit.sub(lampAt).mul(vec3(1.1, 1, 1)).toVar();
  const light = float(0.52).div(dot(to, to).add(0.16));

  const paint = mix(vec3(1, 0.86, 0.68), mix(vec3(0.82, 0.92, 0.86), vec3(1, 0.72, 0.56), step(0.5, two)), step(0.45, one));
  // Things against the back wall: a dark sofa or shelf below, a picture above.
  const furniture = smoothstep(0.34, 0.31, hit.y).mul(step(one.mul(0.4), hit.x)).mul(step(hit.x, one.mul(0.4).add(0.52)));
  const picture = step(0.5, hit.y).mul(step(hit.y, 0.74)).mul(step(two.mul(0.5).add(0.1), hit.x)).mul(step(hit.x, two.mul(0.5).add(0.36)));
  const wall = paint.mul(mix(1, 0.16, furniture)).mul(mix(1, 0.42, picture));
  const level = mix(vec3(0.42, 0.27, 0.17), vec3(1, 0.93, 0.82), up);
  const side = paint.mul(0.78);
  return mix(mix(side, level, onLevel), wall, onBack).mul(light);
});
