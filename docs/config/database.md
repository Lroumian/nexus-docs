# 数据库

生产与联调使用 PostgreSQL 16。API 通过 `DATABASE_URL` 连接，推荐驱动前缀为 `postgresql+asyncpg://`。SQLite 仅适合本地冒烟，部分并发与行锁保证在 SQLite 上并不成立。

## 组件

- 镜像：`postgres:16`
- 数据卷：`postgres_data`
- 健康检查：`pg_isready`

## 初始化与迁移

```bash
cd infrastructure
docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env.dev up -d postgres
docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env.dev --profile migrate run --rm migrate
```

也可以使用仓库脚本 `ENV_FILE=.env.dev COMPOSE_OVERRIDE=docker-compose.dev.yml ./scripts/db-init.sh`。

迁移只通过 `migrate` profile 或受控发布脚本执行。生产保持 `RUN_MIGRATIONS_ON_START=false`。破坏性迁移需要配套回滚方案与备份。Alembic 配置在 `backend/alembic.ini`。

在宿主机对文件型 SQLite 开发库升级示例：

```bash
cd backend
export DATABASE_URL=sqlite+aiosqlite:///./lrm_dev.db
uv run alembic upgrade head
```

## 备份

```bash
cd infrastructure
ENV_FILE=.env.dev ./scripts/backup-postgres.sh
```

输出位于 `backups/`，文件名形如 `lrm-<db>-<时间戳>.sql.gz`。建议在每次发布前以及定期任务中执行。备份文件不要提交到 Git。

## 恢复

恢复会覆盖目标库，必须显式确认，并建议先停止写入流量：

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env.dev stop api worker

CONFIRM_RESTORE=yes BACKUP_FILE=./backups/lrm-lrm_licensing_dev-YYYYMMDD-HHMMSS.sql.gz ENV_FILE=.env.dev ./scripts/restore-postgres.sh

docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env.dev start api worker
./scripts/healthcheck.sh
```

生产恢复需要审批，并先在非生产环境演练。发行物目录是独立的磁盘状态，备份数据库时也应备份制品卷。

## 发布与回滚

推荐使用 `infrastructure/scripts/release.sh`：校验环境 → 构建 → 迁移 → 重启 API/Worker → 健康检查。镜像回滚使用 `rollback.sh` 与上一可用的 `API_IMAGE_TAG`。

镜像回滚不会自动 downgrade schema。若发布包含迁移，需要评估 `alembic downgrade`，更稳妥的是从备份恢复。生产的 schema 回退必须先演练。
