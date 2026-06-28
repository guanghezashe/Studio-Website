import { spawn } from "node:child_process";
import { readdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const toolsRequire = createRequire(path.join(repoRoot, "tools", "package.json"));
const ffmpegPath = toolsRequire("ffmpeg-static");
const ffprobeStatic = toolsRequire("ffprobe-static");
const projectsRoot = path.join(repoRoot, "public", "projects");
const maxBytes = 25 * 1024 * 1024;
const targetBytes = 24 * 1024 * 1024;

function run(executable, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { windowsHide: true });
    let stderr = "";
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(stderr);
      else reject(new Error(`${path.basename(executable)} 退出码 ${code}\n${stderr.slice(-4000)}`));
    });
  });
}

async function listVideos(folder) {
  const output = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const fullPath = path.join(folder, entry.name);
    if (entry.isDirectory()) output.push(...await listVideos(fullPath));
    else if (/\.(mp4|mov|m4v|webm)$/i.test(entry.name)) output.push(fullPath);
  }
  return output;
}

async function probe(file) {
  const output = await new Promise((resolve, reject) => {
    const child = spawn(ffprobeStatic.path, [
      "-v", "error", "-select_streams", "v:0",
      "-show_entries", "stream=width,height:format=duration", "-of", "json", file
    ], { windowsHide: true });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve(stdout) : reject(new Error(stderr)));
  });
  const data = JSON.parse(output);
  return {
    duration: Number(data.format?.duration || 0),
    width: Number(data.streams?.[0]?.width || 0),
    height: Number(data.streams?.[0]?.height || 0)
  };
}

async function encode(file, info, desiredBytes) {
  const tempFile = `${file}.compressed.mp4`;
  const passPrefix = `${file}.ffmpeg-pass`;
  const totalKbps = Math.max(260, Math.floor((desiredBytes * 8 / info.duration / 1000) * 0.96));
  const audioKbps = totalKbps > 420 ? 96 : 48;
  const videoKbps = Math.max(180, totalKbps - audioKbps - 24);
  const scale = info.width >= info.height ? "scale=min(1920\\,iw):-2" : "scale=-2:min(1920\\,ih)";
  const common = [
    "-y", "-i", file, "-map", "0:v:0", "-vf", scale,
    "-c:v", "libx264", "-preset", "medium", "-pix_fmt", "yuv420p",
    "-b:v", `${videoKbps}k`, "-maxrate", `${Math.round(videoKbps * 1.25)}k`,
    "-bufsize", `${Math.round(videoKbps * 2)}k`, "-passlogfile", passPrefix
  ];

  await run(ffmpegPath, [...common, "-pass", "1", "-an", "-f", "mp4", "NUL"]);
  await run(ffmpegPath, [
    ...common, "-pass", "2", "-map", "0:a?", "-c:a", "aac", "-b:a", `${audioKbps}k`,
    "-movflags", "+faststart", "-map_metadata", "0", tempFile
  ]);
  await Promise.all([
    rm(`${passPrefix}-0.log`, { force: true }),
    rm(`${passPrefix}-0.log.mbtree`, { force: true })
  ]);
  return tempFile;
}

async function main() {
  const videos = await listVideos(projectsRoot);
  let compressed = 0;
  let beforeBytes = 0;
  let afterBytes = 0;

  for (const file of videos) {
    const originalSize = (await stat(file)).size;
    beforeBytes += originalSize;
    if (originalSize <= maxBytes) {
      afterBytes += originalSize;
      continue;
    }

    const info = await probe(file);
    if (!info.duration || !info.width || !info.height) throw new Error(`无法读取视频信息：${file}`);
    console.log(`压缩 ${path.relative(projectsRoot, file)} (${(originalSize / 1024 / 1024).toFixed(2)}MB)`);
    let tempFile = await encode(file, info, targetBytes);
    let outputSize = (await stat(tempFile)).size;
    if (outputSize > maxBytes) {
      await rm(tempFile, { force: true });
      tempFile = await encode(file, info, 22 * 1024 * 1024);
      outputSize = (await stat(tempFile)).size;
    }
    if (outputSize > maxBytes) throw new Error(`压缩后仍超过 25MB：${file}`);
    await rm(file, { force: true });
    await rename(tempFile, file);
    compressed += 1;
    afterBytes += outputSize;
  }

  const oversized = [];
  for (const file of videos) {
    const size = (await stat(file)).size;
    if (size > maxBytes) oversized.push(`${path.relative(projectsRoot, file)} ${(size / 1024 / 1024).toFixed(2)}MB`);
  }
  if (oversized.length) throw new Error(`仍有超限视频：\n${oversized.join("\n")}`);
  console.log(JSON.stringify({
    videos: videos.length,
    compressed,
    beforeMB: Number((beforeBytes / 1024 / 1024).toFixed(2)),
    afterMB: Number((afterBytes / 1024 / 1024).toFixed(2)),
    maxMB: 25
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
