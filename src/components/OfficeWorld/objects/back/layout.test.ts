// Run with: npm run test:office
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { COVER, SCREEN, SIGN, TALK } from "./layout.ts";

type Piece = typeof SCREEN;

/** A millimetre: closer than an eye can tell. */
const EVEN = 0.001;

/** What the frame and its white mat take on each side of a picture: BAR and MAT in back_stage.py. */
const BORDER = 0.0145 + 0.018;

/** Edges on the wall. The room sees -Z on the left and +Z on the right. */
const edges = ({ at, half }: Piece) => ({
  left: at[2] - half[2],
  right: at[2] + half[2],
  top: at[1] + half[1],
  bottom: at[1] - half[1],
});
const close = (a: number, b: number, what: string): void =>
  assert.ok(Math.abs(a - b) < EVEN, `${what}: ${a.toFixed(4)} against ${b.toFixed(4)}`);

test("the three pieces under the ON AIR sign make one block with even gaps", () => {
  const [screen, talk, cover] = [SCREEN, TALK, COVER].map(edges);
  close(talk.left, screen.left, "the left edges");
  close(cover.right, screen.right, "the right edges");
  close(talk.top, cover.top, "the tops of the two frames");
  close(talk.bottom, cover.bottom, "the feet of the two frames");
  const between = cover.left - talk.right;
  close(screen.bottom - talk.top, between, "the gap under the screen and the gap between the frames");
  assert.ok(between > 0.03, `the frames nearly touch: ${between.toFixed(3)} m`);
});

test("the ON AIR sign hangs over the middle of the block, clear of it", () => {
  close(SIGN.at[2], SCREEN.at[2], "the middles");
  assert.ok(SIGN.at[1] - SIGN.height / 2 - edges(SCREEN).top > 0.06, "the sign is too close to the screen");
});

test("the frame of the talk has the shape of its card: nothing is cut off or stretched", () => {
  const card = readFileSync("docs/Talks/San Diego Start Up Week 2019/cover.png");
  const shape = card.readUInt32BE(16) / card.readUInt32BE(20);
  const [, high, wide] = TALK.half.map((half) => (half - BORDER) * 2);
  assert.ok(Math.abs(wide / high / shape - 1) < 0.002, `${(wide / high).toFixed(4)} against ${shape.toFixed(4)}`);
});
