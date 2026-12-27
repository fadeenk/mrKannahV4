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

const sitemapUrls = existsSync(sitemap)
  ? [...readFileSync(sitemap, "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => loc)
  : [];
const pathOf = (url) => new URL(url).pathname.replace(/(.)\/$/, "$1");
const isOffice = (path) => /^\/office(-next)?(\/|$)/.test(path);
const officesInSearch = ["/office", "/office-next"];
const officesOutOfSearch = ["/office/credits", "/office-next/credits"];
for (const path of officesInSearch.filter((p) => !sitemapUrls.some((url) => pathOf(url) === p))) {
  problems.push(`${sitemap}: does not list ${path} (check the sitemap ignorePatterns in docusaurus.config.ts)`);
}
for (const path of sitemapUrls.map(pathOf).filter((p) => isOffice(p) && !officesInSearch.includes(p))) {
  problems.push(`${sitemap}: lists ${path} (check the sitemap ignorePatterns in docusaurus.config.ts)`);
}

const attributeOf = (tag, name) => {
  const [, quoted, bare] = tag?.match(new RegExp(`\\s${name}=(?:"([^"]*)"|([^\\s>]+))`)) ?? [];
  return quoted ?? bare;
};
const tagWith = (html, element, attribute, value) =>
  [...html.matchAll(new RegExp(`<${element}\\s[^>]*>`, "g"))]
    .map(([tag]) => tag)
    .find((tag) => attributeOf(tag, attribute) === value);
const metaOf = (html, attribute, value) => attributeOf(tagWith(html, "meta", attribute, value), "content");
const wordsOf = (html, element) =>
  html.match(new RegExp(`<main[\\s>].*?<${element}(?:\\s[^>]*)?>([^<]+)`, "s"))?.[1].trim();

const seenInSearch = new Map();
for (const path of [...officesInSearch, ...officesOutOfSearch]) {
  const file = join(buildDir, path, "index.html");
  if (!existsSync(file)) {
    problems.push(`${file}: missing`);
    continue;
  }
  const html = readFileSync(file, "utf8");
  const inSearch = officesInSearch.includes(path);
  const hasNoIndex = /\bnoindex\b/.test(metaOf(html, "name", "robots") ?? "");
  if (hasNoIndex === inSearch) {
    problems.push(`${file}: ${hasNoIndex ? "carries a noindex tag" : "has no noindex tag"}`);
  }
  if (!inSearch) continue;

  const canonical = attributeOf(tagWith(html, "link", "rel", "canonical"), "href");
  if (!canonical || pathOf(canonical) !== path || !sitemapUrls.includes(canonical)) {
    problems.push(`${file}: canonical address is ${canonical}, not the address of ${path} in the sitemap`);
  }
  const card = metaOf(html, "property", "og:image");
  if (card === undefined || pathOf(card) !== `/img/og${path}.png` || !existsSync(join(buildDir, pathOf(card)))) {
    problems.push(`${file}: share picture is ${card}, not a card of its own (scripts/og-cards.mjs)`);
  }
  const words = {
    title: html.match(/<title[^>]*>([^<]+)/)?.[1],
    description: metaOf(html, "name", "description"),
    heading: wordsOf(html, "h1"),
  };
  for (const [kind, text] of Object.entries(words)) {
    if (!text) problems.push(`${file}: has no ${kind}`);
    else if (seenInSearch.has(text)) problems.push(`${file}: same ${kind} as ${seenInSearch.get(text)}`);
    else seenInSearch.set(text, file);
  }
}
const officeNext = join(buildDir, "office-next", "index.html");
if (existsSync(officeNext) && !/[.!?]$/.test(wordsOf(readFileSync(officeNext, "utf8"), "p") ?? "")) {
  problems.push(`${officeNext}: has no sentence for a crawler without WebGL`);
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
