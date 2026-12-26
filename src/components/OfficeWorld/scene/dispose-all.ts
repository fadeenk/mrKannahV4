/** Throws each thing away, also when another one fails at it. */
export function disposeAll(things: Iterable<{ dispose: () => void } | null>): void {
  for (const thing of things) {
    try {
      thing?.dispose();
    } catch (error) {
      console.warn("[office-next] something was not thrown away.", error);
    }
  }
}
