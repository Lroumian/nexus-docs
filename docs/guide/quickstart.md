# 快速开始

需要 Python 3.12+、[uv](https://github.com/astral-sh/uv)、Node.js 与 pnpm；或使用 Docker Compose 拉起完整栈。以下命令均在官方产品仓库根目录执行，而不是本文档仓库。

## 本地进程

```bash
cd backend
uv sync
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

另开终端启动控制台：

```bash
cd frontend
pnpm install
pnpm dev
```

- 控制台：`http://localhost:5173`
- 健康检查：`http://127.0.0.1:8000/health`
- OpenAPI / Swagger：`http://127.0.0.1:8000/openapi.json`、`http://127.0.0.1:8000/docs`

首次登录前需要配置数据库、执行迁移，并初始化开发数据。默认 `DATABASE_URL` 指向内存 SQLite，只适合冒烟；真实部署请使用 `postgresql+asyncpg://...`。

## Docker Compose

完整栈位于仓库的 `infrastructure/` 目录，包含 PostgreSQL、Redis、API、Caddy，以及 `migrate` profile。开发示例密钥仅限本地，不可用于生产。

```bash
cd infrastructure
cp .env.dev.example .env.dev
docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env.dev up -d --build
docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env.dev --profile migrate run --rm migrate
curl -fsS http://127.0.0.1:8000/health
```

开发环境也可经 Caddy 访问（默认将主机 HTTP 端口映射到 8080）：

```bash
curl -fsS http://127.0.0.1:8080/healthz
```

`/health` 与 `/healthz` 是同一探针的别名，始终返回 HTTP 200。JSON 中 `status` 为 `ok` 或 `degraded`，`db` 为 `up` 或 `down`。生产默认 `RUN_MIGRATIONS_ON_START=false`，迁移只通过 `migrate` profile 或受控发布脚本执行。

## 停止 Compose

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env.dev down
```

加上 `-v` 会删除数据卷并清空本地数据库，请谨慎使用。

## 接着做什么

1. 打开控制台「学习」页（`/learn`），按 [学习与引导](/guide/learn) 走完「简单」阶段：产品、策略、许可证与一次校验。
2. 阅读 [核心概念](/guide/concepts)，确认对象关系；需要串联时再用「进阶 / 行云如水」。
3. 按 [典型流程](/guide/flows) 激活设备或获取租约，并把客户端接到 [对接指南](/integration/)。运行配置见 [配置](/config/)。
