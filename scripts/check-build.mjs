// Checks for defects that typecheck and `docusaurus build` both miss.
// Run after `npm run build`: `npm run check:build`. For a build written
// elsewhere (`npm run build -- --out-dir <dir>`): `npm run check:build -- <dir>`.
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const buildDir = process.argv[2] ?? "build";
if (!existsSync(buildDir)) {
  console.error(`check:build: no ${buildDir}/ directory. Run \`npm run build\` first.`);
  process.exit(1);
}

function* walk(dir, extension) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path, extension);
    else if (extension.test(entry.name)) yield path;
  }
}

const problems = [];

// Every `styles.name` must be a class the sibling CSS module exports.
// `:global(.name)` is not exported, so it is stripped before collecting names.
const moduleImport = /import\s+(\w+)\s+from\s+["'](\.[^"']*\.module\.css)["']/g;
for (const file of walk("src", /\.(tsx|ts|jsx|js)$/)) {
  const source = readFileSync(file, "utf8");
  for (const [, identifier, cssRelative] of source.matchAll(moduleImport)) {
    const cssPath = resolve(dirname(file), cssRelative);
    if (!existsSync(cssPath)) continue;
    const css = readFileSync(cssPath, "utf8").replace(/:global\([^)]*\)/g, "");
    const defined = new Set([...css.matchAll(/\.([A-Za-z_][\w-]*)/g)].map((m) => m[1]));
    const used = source.matchAll(new RegExp(`(?<![\\w./-])${identifier}\\.(?!module\\.css)([A-Za-z_]\\w*)`, "g"));
    for (const name of new Set([...used].map((m) => m[1]))) {
      if (!defined.has(name)) problems.push(`${file}: ${identifier}.${name} is not a class in ${cssRelative}`);
    }
  }
}

// A missing module class inside a template literal renders as the string "undefined".
const undefinedClass = /class="[^"]*\bundefined\b[^"]*"/g;
for (const file of walk(buildDir, /\.html$/)) {
  for (const match of new Set(readFileSync(file, "utf8").match(undefinedClass))) {
    problems.push(`${file}: ${match} (a CSS module class does not exist)`);
  }
}

// GitHub Pages rejects artifacts larger than 1 GB (scripts/optimize-build.mjs
// shrinks built JPEGs to keep the site under it).
let artifactBytes = 0;
for (const file of walk(buildDir, /./)) artifactBytes += statSync(file).size;
if (artifactBytes > 1_000_000_000) {
  problems.push(`${buildDir}: ${artifactBytes} bytes exceeds the 1 GB GitHub Pages artifact limit`);
}

// docs/ is published at /blog; planning docs under docs/superpowers must stay out.
const sitemap = join(buildDir, "sitemap.xml");
if (existsSync(sitemap) && readFileSync(sitemap, "utf8").includes("/superpowers")) {
  problems.push(`${sitemap}: lists /superpowers pages (check docs.exclude in docusaurus.config.ts)`);
}
if (existsSync(join(buildDir, "blog", "superpowers"))) {
  problems.push(`${join(buildDir, "blog", "superpowers")}: planning docs were published`);
}

// /office is in search. Its credits page and /office-next, which is not launched
// yet, are not: they stay out of the sitemap and carry a noindex tag.
const sitemapPaths = existsSync(sitemap)
  ? [...readFileSync(sitemap, "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) =>
      new URL(loc).pathname.replace(/(.)\/$/, "$1"),
    )
  : [];
if (!sitemapPaths.includes("/office")) {
  problems.push(`${sitemap}: does not list /office (check the sitemap ignorePatterns in docusaurus.config.ts)`);
}
for (const path of sitemapPaths.filter((p) => /^\/office(-next)?(\/|$)/.test(p) && p !== "/office")) {
  problems.push(`${sitemap}: lists ${path} (check the sitemap ignorePatterns in docusaurus.config.ts)`);
}
for (const [page, wantNoIndex] of [
  ["office", false],
  ["office/credits", true],
  ["office-next", true],
  ["office-next/credits", true],
]) {
  const file = join(buildDir, page, "index.html");
  if (!existsSync(file)) {
    problems.push(`${file}: missing`);
    continue;
  }
  const hasNoIndex = /<meta[^>]*\bname="?robots"?[^>]*\bnoindex\b/.test(readFileSync(file, "utf8"));
  if (hasNoIndex !== wantNoIndex) {
    problems.push(`${file}: ${hasNoIndex ? "carries a noindex tag" : "has no noindex tag"}`);
  }
}

// The files the /office runtime contract names (design/office/v2/RUNTIME_CONTRACT.md) ship.
const officeModels = join(buildDir, "models", "office");
const officeFiles = ["office.glb", "poster-day.webp", "poster-night.webp"];
for (const atlas of ["room", "furniture", "wall", "props", "plant"]) {
  for (const kind of ["day", "night", "glow"]) {
    officeFiles.push(`lm/${atlas}_${kind}.ktx2`, `lm/${atlas}_${kind}_lo.ktx2`);
  }
}
for (const file of officeFiles.map((f) => join(officeModels, f))) {
  if (!existsSync(file)) problems.push(`${file}: missing (the /office runtime needs it)`);
}

// Cal.com keeps only utm_* from a booking link, so an untagged link books
// with no source. Every booking link in the pages and the vCard (folded
// lines joined first) must carry utm_source.
const bookingLink = /(?:https?:)?\/\/cal\.com\/kannah\/30min[^\s"'<>]*/g;
const bookingFiles = [...walk(buildDir, /\.html$/), ...walk(buildDir, /\.vcf$/)];
for (const file of bookingFiles) {
  const text = readFileSync(file, "utf8").replace(/\r?\n[ \t]/g, "");
  for (const link of new Set(text.match(bookingLink))) {
    if (!/[?&](?:amp;)?utm_source=/.test(link)) {
      problems.push(`${file}: booking link without utm_source: ${link}`);
    }
  }
}

if (problems.length > 0) {
  console.error(`check:build failed (${problems.length}):\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("check:build passed.");
