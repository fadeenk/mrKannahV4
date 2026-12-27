import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import {
  DISPLAY_SNAPSHOT,
  DRONE_MODEL_URL,
  PROBES_URL,
  START_BYTES,
  WORLD_LIGHTMAP_DIR,
  WORLD_MODEL_DIR,
  worldLightmapFile,
} from "../../../data/office-world.ts";
import { DECODER_FILES } from "./decoder-files.ts";

const file = (url: string): string => `static${url}`;

function atlasesOf(url: string): string[] {
  const glb = readFileSync(file(url));
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString("utf8")) as {
    nodes: { extras?: { lm?: string } }[];
  };
  return [...new Set(json.nodes.flatMap((n) => n.extras?.lm ?? []))];
}

for (const first of ["day", "night"] as const)
  test(`the loading bar knows how many bytes come before Enter by ${first}`, () => {
    const world = `${WORLD_MODEL_DIR}world.glb`;
    const atlases = atlasesOf(world);
    assert.ok(atlases.length > 0);
    const files = [
      world,
      DRONE_MODEL_URL,
      PROBES_URL,
      DISPLAY_SNAPSHOT.day,
      DISPLAY_SNAPSHOT.night,
      ...DECODER_FILES.map((name) => `/basis/${name}`),
      ...atlases.flatMap((a) => ([first, "glow"] as const).map((kind) => WORLD_LIGHTMAP_DIR + worldLightmapFile(a, kind, true))),
    ];
    const sum = files.reduce((all, f) => all + statSync(file(f)).size, 0);
    assert.ok(Math.abs(sum / START_BYTES - 1) < 0.01, `START_BYTES is ${START_BYTES}, the files have ${sum}`);
  });
