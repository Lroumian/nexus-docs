# 环境变量

配置遵循十二要素：进程只读取环境变量。基础设施模板见 `infrastructure/.env.example` 与 `.env.dev.example`；API 模板见 `backend/.env.example`。下文列出已在官方模板或 `Settings` 中出现的键，不提供任何真实密钥值。

## 基础设施必填项

| 键 | 含义 |
| --- | --- |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | 数据库账号与库名 |
| `DATABASE_URL` | 应用连接串，建议 `postgresql+asyncpg://...` |
| `REDIS_URL` | Redis，例如 `redis://redis:6379/0` |
| `LRM_HOST` | 对外主机名，供 Caddy 站点使用 |
| `LRM_ENV` | `development`、`staging` 或 `production` |
| `SECRET_KEY` | 基础设施层应用密钥；生产用高强度随机值，例如 `openssl rand -hex 32` |
| `API_IMAGE_TAG` | 镜像标签，便于发布和回滚 |

生产若仍使用示例 `SECRET_KEY`，`./scripts/validate-env.sh` 会失败。

## 基础设施可选项

| 键 | 默认 / 说明 |
| --- | --- |
| `CADDY_ACME_EMAIL` | 空则 Caddy 使用内部自签；生产填写邮箱以启用 ACME |
| `RUN_MIGRATIONS_ON_START` | 默认 `false`，生产保持关闭 |
| `ANALYTICS_SNAPSHOT_INTERVAL_SECONDS` | 默认 `3600` |
| `ANALYTICS_RETENTION_DAYS` | 默认 `365` |
| `API_IMAGE` | 默认 `lrm-licensing-api` |
| `CADDY_HTTP_PORT` / `CADDY_HTTPS_PORT` | 生产 80/443；开发示例常用 8080/8443 |
| `INBOUND_TRUSTED_PROXIES` | 可信反代的精确地址，不要写成整个私网段 |
| `BACKUP_DIR` | 默认 `./backups` |

校验：

```bash
cd infrastructure
./scripts/validate-env.sh .env.dev
docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env.dev config
```

## API 进程

| 键 | 说明 |
| --- | --- |
| `APP_NAME` | 服务标题，默认 `LRM Licensing API` |
| `APP_ENV` | 进程环境；`production` 会拒绝默认密钥并让限流失败关闭 |
| `DEBUG` | 调试开关 |
| `DATABASE_URL` | 异步 SQLAlchemy URL；开发示例可为 SQLite 文件 |
| `API_PREFIX` | 默认 `/api/v1` |
| `REDIS_URL` | 限流与缓存依赖 Redis |
| `CORS_ORIGINS` | 逗号分隔的浏览器来源，默认包含 Vite 开发端口 5173 |
| `PORTAL_URL` | 事务邮件中的门户根地址 |
| `JWT_SECRET` | 管理员 JWT 密钥；生产必须换成非默认值 |
| `JWT_EXPIRE_MINUTES` | 默认 `720` |
| `SIGNING_ENVELOPE_KEY` | 用于封装许可证 / 账户签名私钥的信封密钥；生产必须更换 |
| `WEBHOOK_SIGNING_ENVELOPE_KEY` | Webhook 签名材料的独立信封密钥，不能回退到上一把密钥 |
| `LICENSE_TOKEN_DEFAULT_TTL_DAYS` / `LICENSE_TOKEN_MAX_TTL_DAYS` | License Token 默认与最大有效期，默认 365 天，且默认值不能大于最大值 |
| `MACHINE_TOKEN_NODE_MAX_TTL_DAYS` / `MACHINE_TOKEN_FLOATING_FALLBACK_TTL_DAYS` | Machine Token 有效期；节点锁定硬上限与浮动回退默认均为 90 天。浮动且存在租约时，仍受租约与宽限约束 |
| `WEBHOOK_DELIVERY_LOG_TTL_DAYS` | 投递日志保留天数，默认 90，由 prune 任务清理 |
| `ARTIFACT_DIR` | 发行物目录，默认 `./var/artifacts`；生产需持久化并备份 |
| `ARTIFACT_MAX_BYTES` | 单个制品大小上限，默认 512 MiB |

## 限流

入站限流默认开启。

| 键 | 默认 |
| --- | --- |
| `INBOUND_RATE_LIMIT_SOURCE_PER_MINUTE` | `60` |
| `INBOUND_RATE_LIMIT_GLOBAL_PER_MINUTE` | `3000` |
| `INBOUND_TRUSTED_PROXIES` | 空（独立后端）；Compose 中应设为 Caddy 的精确地址 |
| `WEBHOOK_PUBKEY_RATE_LIMIT_SOURCE_PER_MINUTE` | `60` |
| `WEBHOOK_PUBKEY_RATE_LIMIT_ACCOUNT_PER_MINUTE` | `60` |

达到限额返回 429，并包含 `Retry-After`。不要信任客户端传入的转发头来绕过来源识别；只把精确的反代地址列入可信列表。

下载票据还有一组独立的签发 / 核销限流键，以及 `DOWNLOAD_TICKET_HMAC_KEY`（及可选的上一把密钥）。生产必须设置专用密钥，且不得与 JWT 或信封密钥复用。

## 可选集成

未配置时，对应端点会关闭或返回 404 / 503，而不是使用隐含的生产默认值。

| 键 | 行为 |
| --- | --- |
| `STRIPE_WEBHOOK_SECRET` / `STRIPE_WEBHOOK_TOLERANCE_SECONDS` | 空密钥则禁用 Stripe webhook |
| `SSO_OIDC_ISSUER`、`SSO_OIDC_CLIENT_ID`、`SSO_OIDC_CLIENT_SECRET`、`SSO_OIDC_REDIRECT_URI` | 任一项为空则禁用 OIDC；生产发行人与回调须使用 HTTPS |
| `SSO_OIDC_SCOPES` | 默认 `openid email profile` |
| `SSO_OIDC_ALLOW_EMAIL_LINK` | 默认 `false`；首次登录只允许绑定到已有的有效管理员 |
| `SSO_SAML_*` | 五项必填均设置后才启用 SAML；证书用于校验断言签名 |
| `SMTP_HOST` 等 | 空主机则禁用邮件投递；`POST /passwords` 在 `deliver=true` 时返回 503，`deliver=false` 仍可用 |

这些可选集成的生产验收尚未完成，启用前应在隔离环境按仓库的预检清单验证。
