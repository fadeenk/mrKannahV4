import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

const WORLD = path.join(import.meta.dirname, "..");

// Other powers of a base under 0 need a look at the picture: design/office/next/pixels.mjs finds them.
test("no shader squares with pow(x, 2), which is undefined for a negative x: pow2() is", () => {
  const found = readdirSync(WORLD, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
    .filter((file) => /\bpow\([^()]*,\s*2(\.0*)?\)|\.pow\(2(\.0*)?\)/.test(readFileSync(path.join(WORLD, file), "utf8")));
  assert.deepEqual(found, []);
});
