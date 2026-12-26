import assert from "node:assert/strict";
import { test } from "node:test";
import { BufferAttribute, BufferGeometry } from "three";
import { groupByKind } from "./by-kind.ts";

/** Triangles that share no corner, one of each kind in the list. */
function trianglesOf(kinds: readonly number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("info", new BufferAttribute(Uint8Array.from(kinds.flatMap((k) => [k, 9, 9, 9, k, 9, 9, 9, k, 9, 9, 9])), 4, true));
  g.setIndex(new BufferAttribute(Uint32Array.from({ length: kinds.length * 3 }, (_, i) => i), 1));
  return g;
}
const indexOf = (g: BufferGeometry): number[] => [...(g.index as BufferAttribute).array];

test("the triangles of a group lie together, in the order they had, and none turns around", () => {
  const g = trianglesOf([2, 0, 1, 2]);
  groupByKind(g, [[0, 1], [2]]);
  assert.deepEqual(indexOf(g), [3, 4, 5, 6, 7, 8, 0, 1, 2, 9, 10, 11]);
  assert.deepEqual(g.groups, [{ start: 0, count: 6, materialIndex: 0 }, { start: 6, count: 6, materialIndex: 1 }]);
});

test("a list without a triangle gets no draw", () => {
  const g = trianglesOf([2, 2]);
  groupByKind(g, [[0, 1], [2]]);
  assert.deepEqual(g.groups, [{ start: 0, count: 6, materialIndex: 1 }]);
});

test("a kind that no draw knows is an error, not a hole in a house", () => {
  assert.throws(() => groupByKind(trianglesOf([0, 7]), [[0], [1]]), /surface 7/);
});
