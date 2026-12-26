import { BufferAttribute, type BufferGeometry } from "three";

/**
 * Sorts the triangles of a geometry by the kind of their surface, the first number of `info`, into one group for each
 * list of kinds. A shader takes far longer to compile than its share when it knows all kinds, so each group wears one
 * that knows only its own.
 */
export function groupByKind(geometry: BufferGeometry, lists: readonly (readonly number[])[]): void {
  const { index } = geometry;
  if (!index) throw new Error("A geometry without an index has no triangles to sort.");
  const from = index.array;
  const { array: info, itemSize } = geometry.getAttribute("info") as BufferAttribute;
  const listOf = new Int8Array(256).fill(-1);
  lists.forEach((kinds, list) => {
    for (const kind of kinds) listOf[kind] = list;
  });
  const next = lists.map(() => 0);
  for (let i = 0; i < from.length; i += 3) {
    const kind = info[from[i] * itemSize];
    const list = listOf[kind];
    if (!(list >= 0)) throw new Error(`No draw knows the surface ${kind}.`);
    next[list] += 3;
  }
  geometry.clearGroups();
  let start = 0;
  for (const [list, count] of next.entries()) {
    next[list] = start;
    if (count > 0) geometry.addGroup(start, count, list);
    start += count;
  }
  const sorted = from.slice();
  for (let i = 0; i < from.length; i += 3) {
    const list = listOf[info[from[i] * itemSize]];
    const to = next[list];
    sorted[to] = from[i];
    sorted[to + 1] = from[i + 1];
    sorted[to + 2] = from[i + 2];
    next[list] = to + 3;
  }
  geometry.setIndex(new BufferAttribute(sorted, 1));
}
