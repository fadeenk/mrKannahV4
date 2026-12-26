// Serves /office-next by itself, without Docusaurus, so that several people or agents can test at once.
//
//   node design/office/next/dev.mjs [--port 3120] [--world design/office/next/work/trial]
//
// It rebuilds after a change; reload the page to see it. It serves static/ and, under /preview/, the files of
// design/office/next/work/preview. --world takes the files of /models/world/ from a trial bake (OFFICE_WORLD_OUT)
// where it has them. The real page (npm start, npm run build) stays the reference.

import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const { rspack } = createRequire(import.meta.url)("@rspack/core");
const { values: opt } = parseArgs({
  options: { port: { type: "string", default: "3120" }, world: { type: "string" } },
});
const OUT = path.join(ROOT, "node_modules", ".cache", "office-next", opt.port);
const WORLD = "/models/world/";
const stub = (file) => path.join(HERE, "dev", "stubs", file);

const TYPES = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".html": "text/html",
  ".wasm": "application/wasm",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
};
const PAGE = `<!doctype html><html lang="en" data-theme="light"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>office-next, test page</title>
<link rel="icon" href="data:,"><link rel="stylesheet" href="/_dev/main.css"></head>
<body><div id="__docusaurus"></div><script src="/_dev/main.js"></script></body></html>`;

const compiler = rspack({
  mode: "development",
  devtool: "source-map",
  context: ROOT,
  entry: path.join(HERE, "dev", "main.tsx"),
  output: { path: OUT, publicPath: "/_dev/", filename: "[name].js", chunkFilename: "[name].js", clean: true },
  resolve: {
    extensions: [".tsx", ".ts", ".mjs", ".js", ".json"],
    alias: {
      "@site": ROOT,
      "@docusaurus/Link$": stub("link.tsx"),
      "@docusaurus/useBaseUrl$": stub("use-base-url.ts"),
      "@docusaurus/useDocusaurusContext$": stub("use-docusaurus-context.ts"),
      "@docusaurus/theme-common$": stub("theme-common.ts"),
      "@docusaurus/Head$": stub("head.ts"),
      "@docusaurus/BrowserOnly$": stub("browser-only.ts"),
      "@theme/Heading$": stub("heading.tsx"),
      "@theme/Layout$": stub("layout.tsx"),
    },
  },
  module: {
    rules: [
      {
        test: /\.[jt]sx?$/,
        exclude: /node_modules/,
        type: "javascript/auto",
        loader: "builtin:swc-loader",
        options: {
          jsc: {
            parser: { syntax: "typescript", tsx: true },
            transform: { react: { runtime: "automatic", development: true } },
            target: "es2022",
          },
        },
      },
      { test: /\.module\.css$/, type: "css/module", parser: { namedExports: false } },
      { test: /(?<!\.module)\.css$/, type: "css" },
      { test: /\.(png|jpe?g|webp|svg|mp4|webm|woff2?)$/, type: "asset/resource" },
    ],
  },
  experiments: { css: true },
  performance: false,
});

let settled = Promise.resolve();
let release = () => undefined;
const begin = () => {
  settled = new Promise((resolve) => (release = resolve));
};
begin();
compiler.hooks.invalid.tap("dev", begin);
compiler.watch({ aggregateTimeout: 120, ignored: /node_modules|\.git|[\\/]work[\\/]|[\\/]review[\\/]/ }, (error, stats) => {
  if (error) console.error(error);
  else {
    const { errors = [], time } = stats.toJson({ all: false, errors: true, timings: true });
    console.log(errors.length ? `built with ${errors.length} errors in ${time} ms` : `built in ${time} ms`);
    for (const e of errors.slice(0, 6)) console.log(`${e.moduleName ?? ""}\n${e.message}`);
  }
  release();
});

async function send(req, res, dir, rest) {
  const file = path.join(dir, rest);
  const info = file.startsWith(dir) ? await stat(file).catch(() => null) : null;
  if (!info?.isFile()) return false;
  const headers = { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream", "cache-control": "no-cache" };
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Number(range[2]) : info.size - 1;
  if (range) headers["content-range"] = `bytes ${start}-${end}/${info.size}`;
  res.writeHead(range ? 206 : 200, { ...headers, "content-length": Math.max(0, end - start + 1) });
  if (info.size === 0) res.end();
  else createReadStream(file, { start, end }).pipe(res);
  return true;
}

createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
  await settled;
  if (url.startsWith("/_dev/") && (await send(req, res, OUT, url.slice(6)))) return;
  if (url.startsWith("/preview/") && (await send(req, res, path.join(HERE, "work", "preview"), url.slice(9)))) return;
  if (opt.world && url.startsWith(WORLD) && (await send(req, res, path.resolve(opt.world), url.slice(WORLD.length)))) return;
  if (await send(req, res, path.join(ROOT, "static"), url)) return;
  if (path.extname(url)) res.writeHead(404).end("not found");
  else res.writeHead(200, { "content-type": "text/html" }).end(PAGE);
}).listen(Number(opt.port), () => console.log(`http://localhost:${opt.port}/office-next`));
