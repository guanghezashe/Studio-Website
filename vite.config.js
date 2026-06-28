import { createWriteStream } from "node:fs";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import react from "@vitejs/plugin-react";
import { build, defineConfig } from "vite";

const projectRoot = path.resolve(import.meta.dirname);
const publicRoot = path.join(projectRoot, "public");
const uploadsRoot = path.join(publicRoot, "projects", "uploads");
const projectsRoot = path.join(publicRoot, "projects");

function safeSegment(value, fallback) {
  const clean = String(value || "")
    .trim()
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 120);
  return clean || fallback;
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

async function readJson(req, maxBytes = 20 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new Error("提交的数据过大");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function localStudioApi() {
  let buildTask = null;

  return {
    name: "local-studio-api",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const requestUrl = new URL(req.url || "/", "http://127.0.0.1");
        if (!requestUrl.pathname.startsWith("/__studio/")) return next();

        try {
          if (req.method === "GET" && requestUrl.pathname === "/__studio/status") {
            return sendJson(res, 200, {
              ready: true,
              uploadFolder: "public/projects/uploads",
              deployFolder: "dist"
            });
          }

          if (req.method === "POST" && requestUrl.pathname === "/__studio/upload") {
            const folder = safeSegment(requestUrl.searchParams.get("project"), "未分类作品");
            const fileName = safeSegment(requestUrl.searchParams.get("filename"), "asset");
            const targetFolder = path.join(uploadsRoot, folder);
            const targetPath = path.join(targetFolder, fileName);
            const tempPath = targetPath + ".uploading";
            await mkdir(targetFolder, { recursive: true });
            await rm(tempPath, { force: true });
            try {
              await pipeline(req, createWriteStream(tempPath, { flags: "w" }));
              await rm(targetPath, { force: true });
              await rename(tempPath, targetPath);
            } catch (error) {
              await rm(tempPath, { force: true });
              throw error;
            }
            return sendJson(res, 200, {
              ok: true,
              path: `projects/uploads/${folder}/${fileName}`,
              fileName,
              folder
            });
          }

          if (req.method === "POST" && requestUrl.pathname === "/__studio/projects") {
            const projects = await readJson(req);
            if (!Array.isArray(projects)) throw new Error("作品数据必须是数组");
            await mkdir(projectsRoot, { recursive: true });
            const json = JSON.stringify(projects, null, 2) + "\n";
            await Promise.all([
              writeFile(path.join(projectsRoot, "data.json"), json, "utf8"),
              writeFile(path.join(projectsRoot, "data.js"), `var allProjects = ${json.replace(/\n$/, "")};\n`, "utf8")
            ]);
            return sendJson(res, 200, { ok: true, count: projects.length });
          }

          if (req.method === "POST" && requestUrl.pathname === "/__studio/build") {
            if (buildTask) return sendJson(res, 409, { error: "已有构建任务正在运行" });
            buildTask = build({ root: projectRoot, logLevel: "warn" });
            try {
              await buildTask;
            } finally {
              buildTask = null;
            }
            return sendJson(res, 200, {
              ok: true,
              folder: "dist",
              message: "部署文件夹已生成"
            });
          }

          return sendJson(res, 404, { error: "接口不存在" });
        } catch (error) {
          console.error("[local-studio-api]", error);
          return sendJson(res, 500, { error: error.message || "操作失败" });
        }
      });
    }
  };
}

function cleanProductionOutput() {
  return {
    name: "clean-local-admin-from-production",
    apply: "build",
    async closeBundle() {
      await Promise.all([
        rm(path.join(projectRoot, "dist", "admin.html"), { force: true }),
        rm(path.join(projectRoot, "dist", "assets", "admin.js"), { force: true }),
        rm(path.join(projectRoot, "dist", "assets", "admin.css"), { force: true })
      ]);
    }
  };
}

export default defineConfig({
  plugins: [react(), localStudioApi(), cleanProductionOutput()]
});
