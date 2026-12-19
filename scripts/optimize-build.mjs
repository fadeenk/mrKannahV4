// Docusaurus copies docs and static images into build/ at full resolution.
// Camera originals in docs/Yearly/ make the GitHub Pages artifact exceed the
// 1 GB limit, so resize and recompress the built JPEGs while leaving the
// source files untouched. Runs after `docusaurus build` via scripts/build.mjs.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const MAX_EDGE = 2048;
const JPEG_QUALITY = 80;
const MIN_BYTES = 100 * 1024;
const JPEG_EXTENSIONS = new Set([".jpg", ".jpeg"]);
const IMAGE_DIRS = ["assets/images", "img"];

function* walk(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (entry.isFile()) yield path;
  }
}

function totalBytes(dir) {
  let total = 0;
  for (const file of walk(dir)) total += statSync(file).size;
  return total;
}

function formatMiB(bytes) {
  return `${(bytes / 1048576).toFixed(1)} MiB`;
}

export async function optimizeBuild(buildDir = "build") {
  const root = resolve(buildDir);
  if (!existsSync(root)) {
    throw new Error(`optimize-build: no ${buildDir}/ directory`);
  }

  const before = totalBytes(root);
  const files = IMAGE_DIRS.flatMap((dir) =>
    [...walk(join(root, dir))].filter((file) => JPEG_EXTENSIONS.has(extname(file).toLowerCase())),
  );

  let next = 0;
  let optimized = 0;
  let skipped = 0;
  let failed = 0;
  let jpegBefore = 0;
  let jpegAfter = 0;

  const workers = Math.min(4, os.availableParallelism?.() ?? os.cpus().length);
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (next < files.length) {
        const file = files[next++];
        let originalSize = 0;
        let data;
        try {
          const input = readFileSync(file);
          originalSize = input.length;
          jpegBefore += originalSize;
          // Read into a Buffer first: Sharp keeps a file path handle open on
          // Windows, which makes overwriting the same file fail.
          const metadata = await sharp(input).metadata();
          const longEdge = Math.max(metadata.width ?? 0, metadata.height ?? 0);
          if (originalSize <= MIN_BYTES && longEdge <= MAX_EDGE) {
            skipped++;
            jpegAfter += originalSize;
            continue;
          }
          data = await sharp(input)
            .rotate()
            .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
            .jpeg({ quality: JPEG_QUALITY, mozjpeg: true, progressive: true })
            .toBuffer();
          if (data.length >= originalSize) {
            skipped++;
            jpegAfter += originalSize;
            continue;
          }
        } catch (error) {
          failed++;
          jpegAfter += originalSize;
          console.warn(`optimize-build: skipped ${file}: ${error.message}`);
          continue;
        }
        // Write errors propagate so a partial artifact fails the build.
        writeFileSync(file, data);
        optimized++;
        jpegAfter += data.length;
      }
    }),
  );

  const after = totalBytes(root);
  console.log(`optimize-build: ${optimized} JPEGs optimized, ${skipped} left as-is, ${failed} failed`);
  console.log(`optimize-build: JPEGs ${formatMiB(jpegBefore)} -> ${formatMiB(jpegAfter)}`);
  console.log(`optimize-build: ${buildDir}/ ${formatMiB(before)} -> ${formatMiB(after)}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await optimizeBuild(process.argv[2] ?? "build");
}
