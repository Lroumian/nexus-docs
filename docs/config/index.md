# 部署概览

Nexus 面向 Linux 上的 Docker Compose 自托管，也可以用本地进程开发。优先保持配置简单、可重复，并且把密钥留在环境变量或密钥管理系统中，不要写入 Git。

## 逻辑架构

客户端与控制台先到达 Caddy（TLS 80/443），再反代到 FastAPI / uvicorn（容器内 8000）。API 连接 PostgreSQL；Webhook、心跳与生命周期等 Worker 连接 PostgreSQL 与 Redis。分析快照任务也写入 PostgreSQL。

一次性任务通过 Compose profile 运行，不与常驻进程混在同一生命周期：

- `migrate`：执行 `alembic upgrade head`
- `setup`：首次初始化占位（种子数据以仓库当前脚本为准）

## 环境隔离

| 环境 | Compose 组合 | 环境文件 |
| --- | --- | --- |
| development | 基础文件 + `docker-compose.dev.yml` | `.env.dev` |
| staging | 基础文件 + `docker-compose.prod.yml` | `.env.staging` |
| production | 基础文件 + `docker-compose.prod.yml` | `.env.prod` |

生产部署需要单独审批。数据库不要直接对公网暴露，只让 Caddy 对外。生产保持 `RUN_MIGRATIONS_ON_START=false`。

## 技术栈

Python 3.12+、FastAPI、SQLAlchemy 2.x 异步访问、PostgreSQL 16、Alembic、Redis 7（`maxmemory-policy noeviction`，避免把队列数据挤掉）、Caddy 2。

配置分两层：

1. **基础设施**（`infrastructure/`）：主机名、Compose 镜像标签、Postgres 账号、Caddy 与是否在启动时迁移。
2. **API 进程**（`backend/.env`）：`DATABASE_URL`、`REDIS_URL`、JWT 与信封密钥、限流、CORS、可选的邮件与登录集成。

继续阅读 [环境变量](/config/environment)、[数据库](/config/database)、[反向代理与 TLS](/config/proxy) 和 [Worker](/config/workers)。
