# GitHub + Cloudflare Pages 部署

## 上传 GitHub

仓库只需提交源代码和 `public` 素材。`node_modules` 与 `dist` 已通过 `.gitignore` 排除。

```bash
git add .
git commit -m "Prepare portfolio for deployment"
git branch -M main
git remote add origin <你的 GitHub 仓库地址>
git push -u origin main
```

## Cloudflare Pages 设置

- Framework preset：`Vite`
- Build command：`npm run build`
- Build output directory：`dist`
- Root directory：留空
- Node.js version：`22`（如需环境变量，设置 `NODE_VERSION=22`）

不需要配置 API、数据库或其他环境变量。Cloudflare Pages 在没有顶层 `404.html` 时会自动启用 SPA 路由回退，因此 `/works`、`/contact` 等地址可以直接访问。`_headers` 仅为带内容哈希的前端资源配置长期缓存，并补充浏览器权限限制。

本地作品后台不会进入生产构建；需要更新作品时，仍在本机运行 `npm run dev` 并访问 `/admin.html`。
