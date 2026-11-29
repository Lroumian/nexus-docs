# Worker 与运行参数

常驻 API 之外，Nexus 依赖可调度的 Worker 处理出站 Webhook、机器心跳清理和进程心跳清理。这些入口读取与 API 相同的 `DATABASE_URL` 等配置，应在 `backend/` 目录下运行。

## Webhook 投递

正式投递走 outbox，由 `drain` 排空到期的 pending 记录。`POST /api/v1/webhooks/{id}/ping` 只是管理端同步探测，**不会**排空队列。

```bash
cd backend
uv run python -m app.workers.webhooks drain
uv run python -m app.workers.webhooks drain --batch-size 20
uv run python -m app.workers.webhooks drain-loop --interval-seconds 15 --batch-size 20
uv run python -m app.workers.webhooks prune
```

| 参数 | 用于 | 说明 |
| --- | --- | --- |
| `--batch-size` | `drain` / `drain-loop` | 单次排空上限，默认 20 |
| `--account-id` | `drain` / `drain-loop` | 可选的租户范围 |
| `--interval-seconds` | `drain-loop` | 两次排空之间的休眠，默认 15 |
| `--max-iterations` | `drain-loop` | 默认一直运行直到进程被中断 |
| `--ttl-days` | `prune` | 覆盖 `WEBHOOK_DELIVERY_LOG_TTL_DAYS` |

也可用 `uv run python scripts/webhook_worker.py drain`。cron 示例：每分钟执行一次 `drain`，每天定期 `prune`。若改用 `drain-loop` 长驻，就不要再叠一层密集 cron，以免进程重叠。Kubernetes 可用 `concurrencyPolicy: Forbid` 的 CronJob，或 Deployment 跑循环入口，二者选一即可。

## 机器心跳清理

Worker 读取许可证 `policy_snapshot` 中的心跳策略，而不是热读当前策略行。

```bash
uv run python -m app.workers.machine_heartbeats cull
uv run python -m app.workers.machine_heartbeats cull --account-id <uuid>
```

也可用 `python scripts/machine_heartbeat_worker.py`。管理员可手动触发 `POST /api/v1/machines/heartbeat-cull`。

行为概要：

- `KEEP_DEAD`：保留机器，并在每个生命周期投递一次死亡事件。
- `DEACTIVATE_DEAD`：超过复活窗口后释放有效绑定与开放/宽限租约，扣回席位和并发，吊销 Machine Token，并将机器置为 `DECOMMISSIONED`。
- `ALWAYS_REVIVE` 以及按分钟计算的复活窗口：在窗口内保留，供 `ping-heartbeat` 复活。

## 进程心跳清理

```bash
uv run python -m app.workers.machine_processes cull
uv run python -m app.workers.machine_processes cull --account-id <uuid>
```

管理员可调用 `POST /api/v1/processes/heartbeat-cull`。超过 `last_heartbeat_at + heartbeat_duration` 后进程进入 `DEAD`。`KEEP_DEAD` 保留记录；`DEACTIVATE_DEAD` 在复活窗口外删除记录并释放额度；窗口内的进程可通过 `POST /api/v1/processes/{id}/ping` 复活。死亡事件在每个生命周期只投递一次。

## 日常检查

- 运行 `./scripts/healthcheck.sh`，确认 api、postgres、redis、caddy 健康。
- 发布前执行环境校验与数据库备份，并记录当前 `API_IMAGE_TAG`。
- 发布后检查 `/health` 或 `/healthz`，确认 Worker 没有持续崩溃，迁移版本符合预期。
- 不要在生产把 `RUN_MIGRATIONS_ON_START` 当作常规做法，也不要把真实环境文件提交到 Git。
