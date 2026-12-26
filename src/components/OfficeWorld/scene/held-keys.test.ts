// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { FLIGHT_KEYS, HeldKeys } from "./held-keys.ts";

type Made = Partial<Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "repeat">>;

/** A window of its own with the keys on it, and what the visitor's fingers do to it. */
function keyboard(onControl = false) {
  const page = new EventTarget();
  const stop = new AbortController();
  const pressed: string[] = [];
  const keys = new HeldKeys(page, stop.signal, (code) => pressed.push(code), () => onControl);
  keys.enabled = true;
  const send = (type: string, code: string, made: Made = {}): Event => {
    const flags = { ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, ...made };
    const e = Object.assign(new Event(type, { cancelable: true }), { code, ...flags });
    page.dispatchEvent(e);
    return e;
  };
  return {
    keys,
    pressed,
    stop,
    page,
    down: (code: string, made?: Made) => send("keydown", code, made),
    up: (code: string, made?: Made) => send("keyup", code, made),
  };
}

const flies = (keys: HeldKeys): string[] => [...FLIGHT_KEYS].filter((code) => keys.held(code));

test("a flight key counts from its press to its release", () => {
  for (const code of FLIGHT_KEYS) {
    const { keys, down, up } = keyboard();
    const shiftKey = code.startsWith("Shift");
    assert.ok(down(code, { shiftKey }).defaultPrevented, `${code} scrolls the page`);
    assert.deepEqual(flies(keys), [code]);
    up(code);
    assert.deepEqual(flies(keys), []);
  }
});

test("on a Mac each flight key lets go when Cmd goes down, because its release is never told", () => {
  for (const code of FLIGHT_KEYS) {
    const { keys, down, up } = keyboard();
    down(code, { shiftKey: code.startsWith("Shift") });
    down("MetaLeft", { metaKey: true });
    assert.deepEqual(flies(keys), [], `${code} sticks while Cmd is down`);
    // The letter is released here, and the browser says nothing.
    up("MetaLeft");
    assert.deepEqual(flies(keys), [], `${code} sticks after Cmd`);
  }
});

test("a key that is still down after Cmd flies on with its next repeat", () => {
  const { keys, down, up } = keyboard();
  down("KeyW");
  down("MetaRight", { metaKey: true });
  down("KeyW", { metaKey: true, repeat: true });
  assert.ok(!keys.held("KeyW"));
  up("MetaRight");
  down("KeyW", { repeat: true });
  assert.ok(keys.held("KeyW"));
});

test("Alt gives the keyboard to the menu of the window, so it lets go as well", () => {
  const { keys, down } = keyboard();
  down("KeyW");
  down("AltLeft", { altKey: true });
  assert.deepEqual(flies(keys), []);
});

test("Ctrl alone flies on, and Ctrl with a key lets go", () => {
  const { keys, down, up } = keyboard();
  down("KeyW");
  down("ControlLeft", { ctrlKey: true });
  assert.ok(keys.held("KeyW"), "Ctrl lies under Shift: touching it must not stop a boost");
  down("KeyF", { ctrlKey: true });
  assert.deepEqual(flies(keys), []);
  up("KeyF", { ctrlKey: true });
  up("ControlLeft");
  assert.deepEqual(flies(keys), []);
});

test("a combination is never flight, and keeps what the browser does with it", () => {
  for (const flag of ["ctrlKey", "metaKey", "altKey"] as const) {
    for (const code of [...FLIGHT_KEYS, "KeyE", "KeyF", "KeyR"]) {
      const { keys, pressed, down } = keyboard();
      const e = down(code, { [flag]: true });
      assert.deepEqual([flies(keys), pressed, e.defaultPrevented], [[], [], false], `${flag} ${code}`);
    }
  }
});

test("E, F and R answer once for each press, also after a combination whose release was lost", () => {
  for (const code of ["KeyE", "KeyF", "KeyR"]) {
    const { pressed, down, up } = keyboard();
    down(code);
    down(code, { repeat: true });
    down("MetaLeft", { metaKey: true });
    down(code, { metaKey: true });
    up("MetaLeft");
    // The finger that never left the key only repeats.
    down(code, { repeat: true });
    assert.deepEqual(pressed, [code]);
    down(code);
    assert.deepEqual(pressed, [code, code]);
  }
});

test("Shift lets go when any key says that it is up", () => {
  const { keys, down, up } = keyboard();
  // Windows keeps quiet about the first of two Shift keys that is released.
  down("ShiftLeft", { shiftKey: true });
  down("ShiftRight", { shiftKey: true });
  up("ShiftRight");
  assert.deepEqual(flies(keys), []);
  down("ShiftLeft", { shiftKey: true });
  down("KeyW");
  assert.deepEqual(flies(keys), ["KeyW"]);
  down("ShiftLeft", { shiftKey: true });
  up("KeyD", { shiftKey: true });
  assert.deepEqual(flies(keys), ["KeyW", "ShiftLeft"]);
});

test("the menu of the right button takes the keyboard, so it lets go", () => {
  const { keys, page, down } = keyboard();
  down("KeyW");
  down("Space");
  page.dispatchEvent(new Event("contextmenu"));
  assert.deepEqual(flies(keys), []);
});

test("letting go forgets every key", () => {
  const { keys, down } = keyboard();
  for (const code of FLIGHT_KEYS) down(code, { shiftKey: true });
  assert.equal(flies(keys).length, FLIGHT_KEYS.size);
  keys.letGo();
  assert.deepEqual(flies(keys), []);
});

test("a focused button keeps Space", () => {
  const { keys, down } = keyboard(true);
  assert.ok(!down("Space").defaultPrevented);
  down("KeyW");
  assert.deepEqual(flies(keys), ["KeyW"]);
});

test("before Enter and after the visit no key does anything", () => {
  const { keys, pressed, stop, down } = keyboard();
  keys.enabled = false;
  down("KeyW");
  down("KeyE");
  keys.enabled = true;
  stop.abort();
  down("KeyW");
  down("KeyE");
  assert.deepEqual([flies(keys), pressed], [[], []]);
});
