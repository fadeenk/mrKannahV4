import type { Texture } from "three";
import { Mesh, MeshBasicNodeMaterial, type Node } from "three/webgpu";
import { abs, attribute, cameraPosition, clamp, dot, float, floor, Fn, max, mix, positionWorld, smoothstep, step, texture, vec2, vec3, vec4 } from "three/tsl";
import type { Levels } from "../render/levels";
import { streetGlow } from "./city-light";
import { DIRECTION, STREET_Y } from "./layout.ts";
import { PYRAMID, pyramidPlan, pyramidSize } from "./pyramid-plan.ts";
import { covered, hash2 } from "./rooms";
import { skyLight } from "./sky";
import { seenFar } from "./strip-material";
import { weatherOf } from "./weather";

type F = Node<"float">;

/** Rows of glass up the slope and panes along a row, drawn metres. */
const ROW = 1.8;
const PANE = 1.45;
/** One lamp of an edge with the gap after it, metres, and the seconds that a soft wave of light takes to the tip. */
const LAMP = 3.4;
const CLIMB = 21;
/** The cap of light at the tip: metres down the slope. */
const CAP = 3.1;

/** The pyramid: dark glass that mirrors the sky, four edges of lamps, and the lion and the needle before it. */
export function buildPyramid(levels: Levels, clouds: Texture): Mesh {
  const { clock } = weatherOf(levels);
  const { half, slope, edge } = pyramidSize();
  const m = new MeshBasicNodeMaterial();
  m.name = "Pyramid";
  m.fragmentNode = Fn(() => {
    const kind = attribute<"vec4">("glow", "vec4").w.toVar();
    const is = (what: number): F => step(what - 0.5, kind).mul(step(kind, what + 0.5));
    const tone = attribute<"vec4">("tone", "vec4");
    const paint = tone.rgb.mul(tone.rgb).toVar();
    const n = attribute<"vec4">("normal", "vec4").xyz.normalize().toVar();
    const p = attribute<"vec4">("cell", "vec4").xy.toVar();
    const w = max(p.fwidth(), 1e-4).toVar();
    const at = positionWorld.toVar();
    const ray = at.sub(cameraPosition).normalize().toVar();
    const high = at.y.sub(STREET_Y).max(0).toVar();
    const onGlass = is(PYRAMID.glass).toVar();

    // Glass: fine rows, each at its own small angle, so the sky in it breaks into bands.
    const cell = p.div(vec2(PANE, ROW)).toVar();
    const fine = w.div(vec2(PANE, ROW)).toVar();
    const near = smoothstep(0.75, 0.25, fine.y).toVar();
    const rows = mix(0.62, 1, covered(cell.y, float(0.12), float(0.9), fine.y).clamp(0, 1)).mul(mix(0.93, 1, covered(cell.x, float(0.05), float(0.95), fine.x).clamp(0, 1)));
    const own = hash2(vec2(floor(cell.y), floor(n.x.mul(3)))).sub(0.5);
    const mirrored = ray.reflect(n.add(vec3(0, own.mul(0.035).mul(near), 0)).normalize()).toVar();
    const slant = float(1).sub(abs(dot(ray, n))).max(0).pow(3);
    const drift = mirrored.xz.div(mirrored.y.max(0.05).add(0.35)).mul(0.17).add(vec2(0.0021, -0.0013).mul(clock.mul(1.6)));
    const cloud = smoothstep(0.42, 0.7, texture(clouds, drift).r);
    const mirror = skyLight(levels, mirrored).mul(mix(0.13, 1.3, slant)).mul(rows).toVar();
    const daySky = mirror.mul(cloud.mul(0.75).add(0.72));
    const pane = hash2(floor(cell).add(floor(n.xz.mul(9)))).toVar();
    const seen = covered(cell.y, float(0.3), float(0.72), fine.y).mul(covered(cell.x, float(0.12), float(0.88), fine.x)).clamp(0, 1);
    const rooms = mix(0.04, step(0.96, pane), near.mul(smoothstep(0.8, 0.35, fine.x))).mul(seen).mul(vec3(1, 0.55, 0.22)).mul(0.17);

    // Edges: lamps on a line that is never thinner than a pixel. Three soft waves climb to the tip.
    const up = p.y.div(slope).toVar();
    const inFrom = float(half).mul(float(1).sub(up)).sub(abs(p.x)).mul(slope / Math.hypot(slope, half)).toVar();
    const pixel = inFrom.fwidth().max(1e-3).toVar();
    const line = clamp(max(float(0.3), pixel.mul(0.55)).sub(inFrom).div(pixel).add(0.5), 0, 1);
    const along = up.mul(edge).toVar();
    const lamps = covered(along.div(LAMP), float(0.2), float(0.8), along.fwidth().div(LAMP).clamp(1e-3, 1)).clamp(0, 1);
    const wave = up.mul(3).sub(clock.div(CLIMB / 3)).fract().sub(0.5).mul(5).pow2().negate().exp();
    const tipward = mix(0.75, 1.1, up);
    const edges = vec3(0.7, 0.83, 1).mul(line).mul(lamps.mul(0.86).add(0.14)).mul(wave.mul(1.5).add(0.62)).mul(tipward);
    const fromTip = p.y.sub(slope).negate().toVar();
    const cap = vec3(0.8, 0.9, 1).mul(smoothstep(CAP + 0.5, CAP - 0.5, fromTip).mul(rows).mul(1.9).add(fromTip.div(5.5).negate().exp().mul(0.13)));
    const glass = mirror.mul(1.5).add(rooms).add(streetGlow(high).mul(0.09)).add(edges).add(cap);

    // Sand: gold lamps on the ground before the lion light it from below and in front.
    const lampward = vec3(DIRECTION * -0.32, -0.42, -0.85);
    const stripes = covered(p.y.add(abs(p.x).mul(0.35)).mul(1.75), float(0), float(0.5), w.y.mul(1.75).add(w.x.mul(0.6)).clamp(1e-3, 1)).clamp(0, 1).mul(is(PYRAMID.cloth));
    const soft = max(w.x, w.y).mul(0.6).toVar();
    const spot = (x: number, y: number, rx: number, ry: number): F => {
      const d = vec2(abs(p.x).sub(x).div(rx), p.y.sub(y).div(ry)).length();
      return smoothstep(float(1).add(soft.div(ry)), float(1).sub(soft.div(ry)).max(0), d);
    };
    // Two eyes under dark brows, and a mouth.
    const features = spot(0.42, 12.95, 0.2, 0.24).mul(0.85).max(spot(0.42, 13.55, 0.28, 0.12).mul(0.6)).max(spot(0, 11.05, 0.36, 0.13).mul(0.55)).mul(is(PYRAMID.face));
    const stone = mix(paint, vec3(0.025, 0.07, 0.22), stripes).mul(features.oneMinus()).toVar();
    const lit = max(dot(n, lampward), 0).mul(0.95).add(max(n.y.negate(), 0).mul(0.2)).add(0.07).mul(high.div(26).negate().exp());
    const sand = stone.mul(vec3(1, 0.66, 0.31)).mul(lit).mul(1.45);
    const door = attribute<"vec4">("glow", "vec4").rgb.mul(is(PYRAMID.door));

    return vec4(
      seenFar(levels, clouds, {
        n,
        albedo: mix(stone, vec3(0.012, 0.015, 0.02), onGlass),
        wash: float(0),
        glow: mix(sand.add(door), glass, onGlass),
        dayLight: daySky.mul(onGlass),
      }),
      1,
    );
  })();
  const mesh = new Mesh(pyramidPlan().geometry, m);
  mesh.name = "Pyramid";
  return mesh;
}
