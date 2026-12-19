// Runs `docusaurus build`, then shrinks JPEGs in the output directory.
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { optimizeBuild } from "./optimize-build.mjs";

const args = process.argv.slice(2);
const outDirArg = args.find((arg) => arg.startsWith("--out-dir="));
let outDir = outDirArg?.slice("--out-dir=".length);
if (!outDir) {
  const index = args.indexOf("--out-dir");
  if (index !== -1) outDir = args[index + 1];
}
outDir ??= "build";

const docusaurus = fileURLToPath(
  new URL("../node_modules/@docusaurus/core/bin/docusaurus.mjs", import.meta.url),
);
const result = spawnSync(process.execPath, [docusaurus, "build", ...args], { stdio: "inherit" });
if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

await optimizeBuild(resolve(outDir));
