import { SphereGeometry, Vector3, type Texture } from "three";
import { Mesh, MeshBasicNodeMaterial, type Node } from "three/webgpu";
import { atan, cameraPosition, dot, float, floor, Fn, fract, If, max, mix, normalLocal, positionWorld, smoothstep, uniform, vec2, vec3, vec4 } from "three/tsl";
import type { Levels } from "../render/levels";
import { ballLight, PICTURES, showing, type Picture } from "./ball-program.ts";
import { DRAW } from "./ball-pictures";
import { RAIL_EYE, SCALE, standOf, STREET_Y } from "./layout.ts";
import { covered } from "./rooms";
import { hazeColor } from "./sky";
import { seenFar } from "./strip-material";
import { weatherOf } from "./weather";

export { ballLight };

type F = Node<"float">;
type V3 = Node<"vec3">;

/** Real metres: the ground cuts the ball, so it is wider than it is high. */
export const RADIUS = 78.6 * SCALE;
const CENTRE = 33 * SCALE;
/** The lamps end this high over the street. Below stands the dark ring of the entrances. */
const LAMPS_FROM = 4.6;
/** Rows of panels from the lowest point to the top, and lamps along the edge of one panel. */
const ROWS = 44;
const LAMPS = 5;
/** What the mean picture times this gives is what the eye gets from the middle of the ball. */
const GAIN = 1.12;

/** The screen's own coordinates: to the right of the balcony, up, and toward the balcony. */
function screenAxes(): { right: Vector3; front: Vector3 } {
  const { x, z } = standOf("sphere");
  const front = new Vector3(RAIL_EYE[0] - x, 0, RAIL_EYE[2] - z).normalize();
  return { front, right: new Vector3(0, 1, 0).cross(front) };
}

/** The mean colour that the ball shows now, for materials that its light reaches. */
export function ballMean(levels: Levels): V3 {
  const weather = weatherOf(levels);
  const mean = uniform(new Vector3()).onFrameUpdate((_, self) => {
    const { r, g, b } = ballLight(weather.clock.value, weather, levels.night.value);
    (self as unknown as { value: Vector3 }).value.set(r, g, b);
  });
  return vec3(mean);
}

/** Light from the ball on a surface of the row or the quarter. */
export function ballGlowAt(levels: Levels, at: V3, n: V3): V3 {
  const { x, z } = standOf("sphere");
  const to = vec3(x, STREET_Y + CENTRE, z).sub(at).toVar();
  const far = to.length().max(RADIUS).toVar();
  // So large a lamp also reaches faces that look a little away from it.
  const facing = dot(n, to.div(far)).mul(0.65).add(0.35).max(0);
  return ballMean(levels).mul(facing).mul(float(RADIUS).div(far).pow2()).mul(2.6);
}

/** The great ball of light: pictures of our own on a skin of small lamps. */
export function buildSphere(levels: Levels, clouds: Texture): Mesh {
  const weather = weatherOf(levels);
  const { night } = levels;
  const now = showing(0, { rain: 0, wet: 0, night: 1 });
  let seen = NaN;
  const look = (): void => {
    const clock = weather.clock.value;
    const key = clock + weather.rain.value * 1e6 + weather.wet.value * 1e7 + night.value * 1e8 + (weather.calm ? 1e9 : 0);
    if (key === seen) return;
    seen = key;
    showing(clock, { rain: weather.rain.value, wet: weather.wet.value, night: night.value, calm: weather.calm }, now);
  };
  const live = (read: () => number): F =>
    uniform(0).onFrameUpdate(() => {
      look();
      return read();
    }) as unknown as F;
  const shows = PICTURES.map((picture: Picture) => ({ picture, share: live(() => now[picture].share), age: live(() => now[picture].age) }));

  const { right, front } = screenAxes();
  const m = new MeshBasicNodeMaterial();
  m.name = "Sphere";
  m.fragmentNode = Fn(() => {
    const n = normalLocal.normalize().toVar();
    const p = vec3(dot(n, vec3(right)), n.y, dot(n, vec3(front))).toVar();
    const away = positionWorld.sub(cameraPosition).normalize().toVar();
    const facing = dot(n, away).negate().clamp(0, 1).toVar();

    const picture = vec3(0).toVar();
    for (const { picture: name, share, age } of shows)
      If(share.greaterThan(0.001), () => {
        picture.addAssign(DRAW[name](p, age, clouds).mul(share));
      });

    // The skin: panels in rows around the ball, fewer toward its top so that all are alike, and round lamps in them.
    const row = n.y.clamp(-0.9999, 0.9999).asin().mul(ROWS / Math.PI).toVar();
    const turn = atan(p.x, p.z).div(Math.PI * 2).toVar();
    const count = floor(floor(row).add(0.5).mul(Math.PI / ROWS).cos().mul(ROWS * 2)).max(6).toVar();
    const w = vec2(turn.fwidth().mul(count), row.fwidth()).clamp(1e-3, 1).toVar();
    const place = vec2(turn.mul(count), row).toVar();
    const seam = float(0.035);
    const panels = covered(place.x, seam, seam.oneMinus(), w.x).mul(covered(place.y, seam, seam.oneMinus(), w.y)).clamp(0, 1);
    const fine = w.mul(LAMPS).toVar();
    const lampAt = fract(place.mul(LAMPS)).sub(0.5).length();
    const pixel = max(fine.x, fine.y).toVar();
    // Round lamps where they are large enough; from farther away the same light without a pattern.
    const lamp = mix(smoothstep(float(0.4).add(pixel.mul(0.5)), float(0.4).sub(pixel.mul(0.5)), lampAt).mul(1.7).add(0.08), 1, smoothstep(0.22, 0.6, pixel));

    // A lamp shines straight out, so the ball grows dark toward its rim and looks round.
    const rim = mix(0.12, 1, facing.pow(0.8)).toVar();
    const foot = smoothstep(LAMPS_FROM - 0.5, LAMPS_FROM + 0.4, positionWorld.y.sub(STREET_Y)).toVar();
    const lamps = picture.clamp(0, 1.3).mul(rim).mul(panels.mul(0.5).add(0.5)).mul(lamp).mul(foot).mul(GAIN).toVar();

    // Its dark skin mirrors the sky, most of all at the rim.
    const mirror = facing.oneMinus().pow(4).mul(0.55).add(0.035).toVar();
    const sheen = hazeColor(levels, away.reflect(n)).mul(mirror).toVar();
    return vec4(
      seenFar(levels, clouds, {
        n,
        albedo: vec3(0.03, 0.04, 0.066),
        wash: float(0),
        glow: lamps.add(sheen),
        dayLight: lamps.pow(1.3).mul(2.2).add(sheen.mul(0.5)),
      }),
      1,
    );
  })();
  const { x, z } = standOf("sphere");
  const mesh = new Mesh(new SphereGeometry(RADIUS, 96, 56), m);
  mesh.name = "Sphere";
  mesh.position.set(x, STREET_Y + CENTRE, z);
  return mesh;
}
