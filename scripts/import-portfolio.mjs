import { copyFile, mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.resolve(process.argv[2] || "E:\\codex\\工作室作品集");
const publicRoot = path.join(repoRoot, "public");
const projectsRoot = path.join(publicRoot, "projects");
const libraryRoot = path.join(projectsRoot, "library");

const categoryConfig = new Map([
  ["产品视频", { workType: "animation", label: "产品动画", role: "三维动画 / 渲染 / 后期制作", listCopy: "围绕产品形态与使用场景展开的三维动态视觉", detailCopy: "以三维动画呈现产品形态、结构细节与核心价值。" }],
  ["产品动画", { workType: "animation", label: "产品动画", role: "三维动画 / 渲染 / 后期制作", listCopy: "围绕产品形态与使用场景展开的三维动态视觉", detailCopy: "以三维动画呈现产品形态、结构细节与核心价值。" }],
  ["产品卖点", { workType: "selling-point", label: "产品卖点", role: "卖点策划 / 三维动画 / 后期制作", listCopy: "将材料性能与产品卖点转化为直观的动态表达", detailCopy: "将材料性能与功能卖点转化为清晰、直观的动态视觉。" }],
  ["产品静帧", { workType: "still", label: "产品静帧", role: "三维建模 / 材质 / 静帧渲染", listCopy: "以造型、材质与光影呈现产品细节和真实质感", detailCopy: "通过造型、材质与光影控制，准确呈现产品细节与真实质感。" }]
]);

const knownClients = [
  ["太平鸟男装", "太平鸟"], ["太平鸟女装", "太平鸟"], ["太平鸟童装", "太平鸟"],
  ["迪桑特", "迪桑特"], ["轻功体育", "轻功体育"], ["babycare", "babycare"],
  ["Ledibaby", "Ledibaby"], ["MINI A TURE", "MINI A TURE"], ["moodytiger", "moodytiger"],
  ["bvya", "BVYA"], ["OEAK", "OEAK"], ["Fila", "FILA"], ["gb", "gb"],
  ["嫚熙", "嫚熙"], ["铜牛", "铜牛"], ["飞比特", "飞比特"], ["乐町", "乐町"],
  ["菇凉家", "菇凉家"], ["莱马", "莱马"]
];

const videoExtensions = new Set([".mp4", ".webm", ".mov", ".m4v"]);
const imageExtensions = new Set([".png", ".jpg", ".jpeg", ".webp", ".avif"]);

function toUrlPath(...parts) {
  return parts.join("/").replaceAll("\\", "/");
}

function titleFromFile(fileName) {
  return path.basename(fileName, path.extname(fileName)).trim();
}

function dedupeKey(title) {
  return title.toLocaleLowerCase("zh-CN").replace(/(?:[-_\s]*(?:定稿版|最终版|final))$/i, "").replace(/[\s_-]+/g, "-");
}

function isFinalVersion(title) {
  return /(?:定稿版|最终版|final)$/i.test(title);
}

function inferClient(title) {
  const known = knownClients.find(([prefix]) => title.toLocaleLowerCase("zh-CN").startsWith(prefix.toLocaleLowerCase("zh-CN")));
  if (known) return known[1];
  const separated = title.match(/^(.+?)[-—_]/)?.[1]?.trim();
  if (separated && separated.length <= 24 && !/^(毛发|面料|材质|产品|发热|抗菌|防水|透气)$/.test(separated)) return separated;
  const latinBrand = title.match(/^[A-Za-z][A-Za-z\s.]*/)?.[0]?.trim();
  return latinBrand && latinBrand.length >= 2 ? latinBrand : "品牌客户";
}

function dateFromMtime(value) {
  return `${value.getFullYear()}.${String(value.getMonth() + 1).padStart(2, "0")}`;
}

async function main() {
  const sourceInfo = await stat(sourceRoot);
  if (!sourceInfo.isDirectory()) throw new Error(`作品目录不存在：${sourceRoot}`);

  const relativeTarget = path.relative(publicRoot, projectsRoot);
  if (!relativeTarget || relativeTarget.startsWith("..") || path.isAbsolute(relativeTarget)) {
    throw new Error(`拒绝清理不安全的目标目录：${projectsRoot}`);
  }

  const categoryFolders = (await readdir(sourceRoot, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && categoryConfig.has(entry.name))
    .sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
  const projects = [];
  const filesToCopy = [];
  const seen = new Map();

  for (const folder of categoryFolders) {
    const config = categoryConfig.get(folder.name);
    const folderPath = path.join(sourceRoot, folder.name);
    const entries = (await readdir(folderPath, { withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
    const entryNames = new Set(entries.map((entry) => entry.name.toLocaleLowerCase("zh-CN")));

    for (const entry of entries) {
      const extension = path.extname(entry.name).toLocaleLowerCase("en-US");
      if (!videoExtensions.has(extension) && !imageExtensions.has(extension)) continue;
      const title = titleFromFile(entry.name);
      if (imageExtensions.has(extension) && /-poster$/i.test(title)) {
        filesToCopy.push({ folder: folder.name, name: entry.name });
        continue;
      }

      const key = `${config.workType}:${dedupeKey(title)}`;
      const previousIndex = seen.get(key);
      if (previousIndex !== undefined) {
        const previous = projects[previousIndex];
        if (!isFinalVersion(title) || isFinalVersion(previous.title)) continue;
        projects[previousIndex] = null;
      }

      const info = await stat(path.join(folderPath, entry.name));
      const mediaPath = toUrlPath("projects", "library", folder.name, entry.name);
      const project = {
        slug: `${config.workType}-${String(projects.length + 1).padStart(3, "0")}`,
        title,
        cat: videoExtensions.has(extension) ? "video" : "image",
        workType: config.workType,
        tags: [config.label, videoExtensions.has(extension) ? "视频" : "静帧"],
        desc: config.listCopy,
        detail: {
          client: inferClient(title),
          date: dateFromMtime(info.mtime),
          role: config.role,
          desc: `${title}。${config.detailCopy}`
        }
      };

      if (videoExtensions.has(extension)) {
        project.video = mediaPath;
        const posterName = `${title}-poster.png`;
        if (entryNames.has(posterName.toLocaleLowerCase("zh-CN"))) {
          project.poster = toUrlPath("projects", "library", folder.name, posterName);
        }
      } else {
        project.poster = mediaPath;
      }

      seen.set(key, projects.length);
      projects.push(project);
      filesToCopy.push({ folder: folder.name, name: entry.name });
    }
  }

  const finalProjects = projects.filter(Boolean).map((project, index) => ({
    ...project,
    slug: `${project.workType}-${String(index + 1).padStart(3, "0")}`
  }));

  await rm(projectsRoot, { recursive: true, force: true });
  await mkdir(libraryRoot, { recursive: true });
  for (const file of filesToCopy) {
    const destinationFolder = path.join(libraryRoot, file.folder);
    await mkdir(destinationFolder, { recursive: true });
    await copyFile(path.join(sourceRoot, file.folder, file.name), path.join(destinationFolder, file.name));
  }

  const json = `${JSON.stringify(finalProjects, null, 2)}\n`;
  await writeFile(path.join(projectsRoot, "data.json"), json, "utf8");
  await writeFile(path.join(projectsRoot, "data.js"), `var allProjects = ${json.trimEnd()};\n`, "utf8");
  const counts = finalProjects.reduce((result, project) => {
    result[project.workType] = (result[project.workType] || 0) + 1;
    return result;
  }, {});
  console.log(JSON.stringify({ sourceRoot, projectsRoot, copiedFiles: filesToCopy.length, projects: finalProjects.length, counts }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
