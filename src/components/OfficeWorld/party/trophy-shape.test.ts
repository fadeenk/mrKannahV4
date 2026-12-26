// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import { HULL, TROPHY } from "./trophy-place.ts";
import { trophyShape } from "./trophy-shape.ts";

const { gold, dark } = trophyShape();

function* corners(): Generator<{ p: Vector3; n: Vector3 }> {
  for (const g of [gold, dark]) {
    const [position, normal] = [g.getAttribute("position"), g.getAttribute("normal")];
    for (let i = 0; i < position.count; i++)
      yield { p: new Vector3().fromBufferAttribute(position, i), n: new Vector3().fromBufferAttribute(normal, i) };
  }
}

test("the whole trophy is inside of what the drone meets, from the floor to its top", () => {
  let [low, high] = [Infinity, -Infinity];
  for (const { p } of corners()) {
    [low, high] = [Math.min(low, p.y), Math.max(high, p.y)];
    const i = Math.max(1, HULL.findIndex(([, y]) => y >= p.y - 1e-6));
    const [[ra, ya], [rb, yb]] = [HULL[i - 1], HULL[i]];
    const wide = yb > ya ? ra + ((rb - ra) * (p.y - ya)) / (yb - ya) : rb;
    assert.ok(Math.hypot(p.x, p.z) <= wide + 1e-6, `${Math.hypot(p.x, p.z)} wide at ${p.y}, and the hull ${wide}`);
  }
  assert.ok(Math.abs(low) < 1e-6 && high <= TROPHY.height && high > TROPHY.height - 0.006, `from ${low} to ${high}`);
});

test("every surface has a normal, and its triangles look the same way as it", () => {
  const [a, b, c, n, m] = [0, 1, 2, 3, 4].map(() => new Vector3());
  for (const g of [gold, dark]) {
    const [position, normal, index] = [g.getAttribute("position"), g.getAttribute("normal"), g.getIndex()];
    assert.ok(index);
    let wrong = 0;
    for (let i = 0; i < index.count; i += 3) {
      const [ia, ib, ic] = [0, 1, 2].map((k) => index.getX(i + k));
      a.fromBufferAttribute(position, ia);
      n.subVectors(b.fromBufferAttribute(position, ib), a).cross(c.fromBufferAttribute(position, ic).sub(a));
      if (n.length() < 1e-12) continue;
      m.fromBufferAttribute(normal, ia).add(b.fromBufferAttribute(normal, ib)).add(c.fromBufferAttribute(normal, ic));
      assert.ok(Number.isFinite(m.x + m.y + m.z) && m.length() > 0.5, "a surface without a normal");
      if (n.dot(m) <= 0) wrong++;
    }
    assert.ok(wrong < index.count / 3 / 200, `${wrong} of ${index.count / 3} look the other way`);
  }
});

test("it stays light enough to draw", () => {
  const triangles = [gold, dark].reduce((sum, g) => sum + (g.getIndex()?.count ?? 0) / 3, 0);
  assert.ok(triangles > 2000 && triangles < 24_000, `${triangles} triangles`);
});
