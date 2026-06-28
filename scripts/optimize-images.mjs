import { readFile, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const toolsRequire = createRequire(path.join(repoRoot, "tools", "package.json"));
const sharp = toolsRequire("sharp");
const publicRoot = path.join(repoRoot, "public");
const dataPath = path.join(publicRoot, "projects", "data.json");

function collectImagePaths(value, output = new Set()) {
  if (typeof value === "string" && /^projects\/.+\.(png|jpe?g)$/i.test(value)) output.add(value);
  else if (Array.isArray(value)) value.forEach((item) => collectImagePaths(item, output));
  else if (value && typeof value === "object") Object.values(value).forEach((item) => collectImagePaths(item, output));
  return output;
}

function replacePaths(value, replacements) {
  if (typeof value === "string") return replacements.get(value) || value;
  if (Array.isArray(value)) return value.map((item) => replacePaths(item, replacements));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replacePaths(item, replacements)]));
  }
  return value;
}

async function main() {
  const projects = JSON.parse(await readFile(dataPath, "utf8"));
  const imagePaths = [...collectImagePaths(projects)];
  const replacements = new Map();
  let beforeBytes = 0;
  let afterBytes = 0;

  for (const urlPath of imagePaths) {
    const sourcePath = path.join(publicRoot, ...urlPath.split("/"));
    const targetUrl = urlPath.replace(/\.(png|jpe?g)$/i, ".webp");
    const targetPath = path.join(publicRoot, ...targetUrl.split("/"));
    const sourceSize = (await stat(sourcePath)).size;
    await sharp(sourcePath)
      .rotate()
      .resize({ width: 1920, height: 1920, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82, effort: 6, smartSubsample: true })
      .toFile(targetPath);
    const targetSize = (await stat(targetPath)).size;
    beforeBytes += sourceSize;
    if (targetSize < sourceSize) {
      replacements.set(urlPath, targetUrl);
      afterBytes += targetSize;
      await rm(sourcePath, { force: true });
    } else {
      afterBytes += sourceSize;
      await rm(targetPath, { force: true });
    }
  }

  const optimized = replacePaths(projects, replacements);
  const json = `${JSON.stringify(optimized, null, 2)}\n`;
  await writeFile(dataPath, json, "utf8");
  await writeFile(path.join(publicRoot, "projects", "data.js"), `var allProjects = ${json.trimEnd()};\n`, "utf8");
  console.log(JSON.stringify({
    images: imagePaths.length,
    converted: replacements.size,
    beforeMB: Number((beforeBytes / 1024 / 1024).toFixed(2)),
    afterMB: Number((afterBytes / 1024 / 1024).toFixed(2))
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
