export async function keepMouseFree(target) {
  await target.addInitScript(() => {
    if (!("requestPointerLock" in Element.prototype)) return;
    let held = null;
    const tell = () => document.dispatchEvent(new Event("pointerlockchange"));
    const define = (object, name, what) => Object.defineProperty(object, name, { configurable: true, ...what });

    define(Element.prototype, "requestPointerLock", {
      writable: true,
      value() {
        held = this;
        return Promise.resolve().then(tell);
      },
    });
    define(Document.prototype, "exitPointerLock", {
      writable: true,
      value() {
        if (!held) return;
        held = null;
        queueMicrotask(tell);
      },
    });
    define(Document.prototype, "pointerLockElement", { get: () => (held?.isConnected ? held : null) });

    const sent = new WeakSet();
    for (const type of ["mousemove", "mousedown", "mouseup", "click", "dblclick", "auxclick", "contextmenu", "wheel", "pointermove", "pointerdown", "pointerup"]) {
      window.addEventListener(
        type,
        (e) => {
          const to = document.pointerLockElement;
          if (!to || !e.isTrusted || sent.has(e) || e.target === to || (e.pointerType && e.pointerType !== "mouse")) return;
          if (type === "click" && e.detail === 0) return;
          e.stopImmediatePropagation();
          e.preventDefault();
          const again = new e.constructor(e.type, e);
          sent.add(again);
          to.dispatchEvent(again);
        },
        { capture: true, passive: false },
      );
    }
  });
}
