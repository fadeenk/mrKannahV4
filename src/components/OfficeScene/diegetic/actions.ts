/**
 * The DOM controls in the layer's action list, by key. A 3D button clicks its DOM twin, so both
 * run the same handler: the same href, target, download behaviour and share sheet as /card.
 */
export class ActionRegistry {
  private readonly elements = new Map<string, HTMLElement>();

  ref(key: string): (el: HTMLElement | null) => void {
    return (el) => {
      if (el) this.elements.set(key, el);
      else this.elements.delete(key);
    };
  }

  /** Clicks the DOM control; called from a 3D click handler, so the user activation carries over. */
  run(key: string): void {
    this.elements.get(key)?.click();
  }
}
