import type { Node } from "three/webgpu";
import { abs, If } from "three/tsl";

type F = Node<"float">;
/** What the shader does for each kind of surface. */
export type Branches<K extends number> = Readonly<Record<K, () => void>>;

/** Runs the branch of the pixel's own `kind`. `kinds` are all that this draw holds, so the last one needs no question. */
export function branch<K extends number>(kind: F, kinds: readonly K[], branches: Branches<K>): void {
  const last = branches[kinds[kinds.length - 1]];
  if (kinds.length === 1) return last();
  const is = (k: K): Node<"bool"> => abs(kind.sub(k)).lessThan(0.5) as unknown as Node<"bool">;
  let chain = If(is(kinds[0]), branches[kinds[0]]);
  for (const k of kinds.slice(1, -1)) chain = chain.ElseIf(is(k), branches[k]);
  chain.Else(last);
}
