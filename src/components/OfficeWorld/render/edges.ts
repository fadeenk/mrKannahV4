import type { Texture } from "three";
import type { Node } from "three/webgpu";
import { abs, clamp, dot, float, Fn, If, max, min, select, smoothstep, texture, uv, vec2, vec3, vec4 } from "three/tsl";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V4 = Node<"vec4">;

/** A step in light counts as an edge from this much on, and from this share of the brightest neighbour. */
const LEAST = 0.05;
const SHARE = 0.125;
/** Pixels between two looks along an edge for its end: near the pixel each one counts, far away only the direction. */
const STRIDES = [1, 1, 1, 1, 1.5, 2, 2, 2, 4, 8] as const;
/** How much a single pixel that stands out gives way to its neighbours. More would blur small print. */
const LONE = 0.3;

const light = (c: V4): F => dot(c.rgb, vec3(0.299, 0.587, 0.114));

/**
 * Smooths the stairs on the edges of a finished picture. After FXAA 3.11, Copyright (c) 2014-2015, NVIDIA CORPORATION,
 * BSD 3-Clause licence. The four samples of a pixel are averaged as light, so on the edge of a lamp one of them is
 * enough for white, and the edge stays a stair. What an eye sees as an edge is known only here, after the tone curve.
 */
export const smoothEdges = (picture: Texture, texel: V2): V4 =>
  Fn(() => {
    const at = uv();
    const look = (x: number, y: number): F => light(texture(picture, at.add(texel.mul(vec2(x, y)))));
    const own = texture(picture, at).toVar();
    const m = light(own).toVar();
    const [n, s, w, e] = [look(0, -1).toVar(), look(0, 1).toVar(), look(-1, 0).toVar(), look(1, 0).toVar()];
    const most = max(m, max(max(n, s), max(w, e))).toVar();
    const step = most.sub(min(m, min(min(n, s), min(w, e)))).toVar();
    const out = vec4(own).toVar();

    If(step.greaterThan(max(float(LEAST), most.mul(SHARE))), () => {
      const [nw, ne, sw, se] = [look(-1, -1).toVar(), look(1, -1).toVar(), look(-1, 1).toVar(), look(1, 1).toVar()];
      const bend = (a: F, middle: F, b: F): F => abs(a.add(b).sub(middle.mul(2)));
      const level = bend(nw, w, sw).add(bend(n, m, s).mul(2)).add(bend(ne, e, se));
      const upright = bend(nw, n, ne).add(bend(w, m, e).mul(2)).add(bend(sw, s, se));
      const flat = level.greaterThanEqual(upright).toVar();

      // The side of the pixel that the edge runs on.
      const [before, after] = [select(flat, n, w).toVar(), select(flat, s, e).toVar()];
      const [toBefore, toAfter] = [abs(before.sub(m)).toVar(), abs(after.sub(m)).toVar()];
      const first = toBefore.greaterThanEqual(toAfter).toVar();
      const jump = max(toBefore, toAfter).mul(0.25).toVar();
      const across = select(flat, vec2(0, texel.y), vec2(texel.x, 0)).mul(select(first, -1, 1)).toVar();
      const middle = select(first, before, after).add(m).mul(0.5).toVar();
      const along = select(flat, vec2(texel.x, 0), vec2(0, texel.y)).toVar();

      const start = at.add(across.mul(0.5)).toVar();
      /** Walks along the edge to its end: how many pixels it is away, and how the light stands to the middle there. */
      const walk = (way: 1 | -1): { far: F; end: F } => {
        const far = float(0).toVar();
        const end = float(0).toVar();
        const going = float(1).toVar();
        for (const stride of STRIDES) {
          far.addAssign(going.mul(stride));
          If(going.greaterThan(0), () => {
            end.assign(light(texture(picture, start.add(along.mul(far.mul(way))))).sub(middle));
            going.assign(select(abs(end).greaterThanEqual(jump), float(0), float(1)));
          });
        }
        return { far, end };
      };
      const [back, ahead] = [walk(-1), walk(1)];
      const near = back.far.lessThan(ahead.far);
      const end = select(near, back.end, ahead.end);
      // Only the half of the stair whose end goes the other way moves.
      const turns = end.mul(m.sub(middle)).lessThan(0);
      const share = select(turns, float(0.5).sub(min(back.far, ahead.far).div(back.far.add(ahead.far))), float(0));

      const around = n.add(s).add(w).add(e).mul(2).add(nw).add(ne).add(sw).add(se).div(12);
      const alone = smoothstep(0, 1, clamp(abs(around.sub(m)).div(step), 0, 1));
      const moved = max(share, alone.mul(alone).mul(LONE));
      out.assign(texture(picture, at.add(across.mul(moved))));
    });
    return out;
  })() as unknown as V4;
