// Run with: npm run test:office
import assert from "node:assert/strict";
import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { Downloads, tryAgain } from "./downloads.ts";

const FILE = Buffer.alloc(40_000, 7);
const QUICK = { silence: 150, pauses: [5, 10] };

let server: Server;
let base = "";
/** Answers by path; each gets how often the path was asked for before. */
const answers: Record<string, (res: ServerResponse, before: number) => void> = {
  "/good": (res) => res.end(FILE),
  "/gone": (res) => res.writeHead(404).end(),
  "/drops": (res, before) => {
    if (before === 2) res.end(FILE);
    else res.writeHead(200, { "content-length": FILE.length }).write(FILE.subarray(0, 9000), () => res.destroy());
  },
  "/busy": (res, before) => (before === 0 ? res.writeHead(503).end() : res.end(FILE)),
  "/crowded": (res, before) => (before === 0 ? res.writeHead(429).end() : res.end(FILE)),
  "/silent": (res) => res.writeHead(200, { "content-length": FILE.length }).write(FILE.subarray(0, 100)),
};
const asked = new Map<string, number>();

before(async () => {
  server = createServer((req, res) => {
    const path = req.url ?? "";
    const times = asked.get(path) ?? 0;
    asked.set(path, times + 1);
    answers[path](res, times);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => {
  server.closeAllConnections();
  server.close();
});

test("a file arrives whole, also after the line dropped two times, and its bytes count once", async () => {
  const downloads = new Downloads(new AbortController().signal, undefined, QUICK);
  for (const path of ["/good", "/drops", "/busy", "/crowded"]) {
    const from = downloads.received;
    assert.deepEqual(Buffer.from(await downloads.get(base + path)), FILE);
    assert.equal(downloads.received - from, FILE.length);
  }
  assert.equal(asked.get("/drops"), 3);
});

test("a file that is not there is asked for once", async () => {
  const downloads = new Downloads(new AbortController().signal, undefined, QUICK);
  await assert.rejects(downloads.get(`${base}/gone`), /HTTP 404/);
  assert.equal(asked.get("/gone"), 1);
});

test("other work gets the same number of tries, until another one would not help", async () => {
  let tries = 0;
  const fails = async (): Promise<never> => {
    tries++;
    throw new Error(`try ${tries}`);
  };
  await assert.rejects(tryAgain(fails, () => false, [1, 1]), /try 3/);
  assert.equal(tries, 3);
  await assert.rejects(tryAgain(fails, () => true, [1, 1]), /try 4/);
  assert.equal(tries, 4);
});

test("a silent line fails in the end, and does not wait for ever", async () => {
  const downloads = new Downloads(new AbortController().signal, undefined, QUICK);
  await assert.rejects(downloads.get(`${base}/silent`), /silent/);
  assert.equal(asked.get("/silent"), 3);
  assert.equal(downloads.received, 0);
});

test("leaving ends what runs and refuses what comes", async () => {
  const leaving = new AbortController();
  const downloads = new Downloads(leaving.signal, undefined, { silence: 5000, pauses: [5, 5] });
  const runs = downloads.get(`${base}/silent`);
  setTimeout(() => leaving.abort(new Error("left")), 40);
  await assert.rejects(runs, /left/);
  const before = asked.get("/good");
  await assert.rejects(downloads.get(`${base}/good`), /left/);
  assert.equal(asked.get("/good"), before);
});
