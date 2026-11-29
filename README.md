# Nexus 文档

这是 [Nexus](https://github.com/Lroumian/Nexus) / LRM Licensing 的公开产品文档站，使用 VitePress 构建，并通过 GitHub Pages 发布。

- 文档站点：https://lroumian.github.io/nexus-docs/
- 源码仓库：https://github.com/Lroumian/nexus-docs

栏目固定为四块：**介绍**、**API**、**配置**、**对接**。内容只描述官方产品仓库中已经落地的契约，不以内部设计稿或未实现接口为准。

## 本地预览

需要 Node.js 20 或更高版本。

```bash
git clone https://github.com/Lroumian/nexus-docs.git
cd nexus-docs
npm install
npm run docs:dev
```

开发服务器会使用站点 base 路径 `/nexus-docs/`，请在浏览器打开提示的本地地址（通常是 `http://localhost:5173/nexus-docs/`）。

```bash
npm run docs:build
npm run docs:preview
```

`docs:build` 把静态文件输出到 `docs/.vitepress/dist`。`docs:preview` 用于本地预览该构建结果。

## 发布

当前站点由 `gh-pages` 分支上的构建结果提供，Pages 源指向该分支的根目录。更新文档后，在 `main` 上构建并把 `docs/.vitepress/dist` 发布到 `gh-pages`。

推荐改为 GitHub Actions 自动部署：把 [`scripts/github-pages-workflow.yml`](./scripts/github-pages-workflow.yml) 复制为 `.github/workflows/pages.yml`，再把仓库 Settings → Pages 的源改为 GitHub Actions。若首次推送工作流文件需要账户授予 `workflow` 权限，或首次运行需要在 Actions 页面批准，完成后再等待部署结束。

## 许可

文档与站点源码的使用范围以本仓库实际声明为准。
