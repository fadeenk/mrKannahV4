// Plays the browser's mouse capture inside the page. On Windows a real capture holds the computer's own mouse in the
// browser's window, also when that window is hidden, so a test run would take the mouse from the person at the desk.
// Every script that opens a browser of its own calls this before it goes to a page.

/** `target` is a Playwright page or browser context. */
export async function keepMouseFree(target) {
  await target.addInitScript(() => {
    // A browser without mouse capture stays without it.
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

    // While the mouse is held, its events go to the element that holds it, wherever the pointer is.
    const sent = new WeakSet();
    for (const type of ["mousemove", "mousedown", "mouseup", "click", "dblclick", "auxclick", "contextmenu", "wheel", "pointermove", "pointerdown", "pointerup"]) {
      window.addEventListener(
        type,
        (e) => {
          const to = document.pointerLockElement;
          if (!to || !e.isTrusted || sent.has(e) || e.target === to || (e.pointerType && e.pointerType !== "mouse")) return;
          // A press on a button with the keyboard is a click as well, and it has no place on the screen.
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
