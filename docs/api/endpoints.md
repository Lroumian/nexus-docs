# 端点参考

除非另有说明，路径都相对于 `/api/v1`。下表覆盖已经落地的主要授权与运行时接口。管理面还有账户、团队、审计、请求日志、检索、计费与扩展集成等路由，完整列表以 `/openapi.json` 为准。

健康检查同时挂在服务根路径与前缀下：`GET /health` 与 `GET /api/v1/health` 均可。

## 健康检查

`GET /health`（别名 `/healthz`、`/ping`）始终返回 HTTP 200：

<EndpointSample
  method="GET"
  path="/health"
  status="200"
  auth="无需认证"
  response='{"status":"ok","db":"up"}'
  note="数据库探活失败时，status 为 degraded，db 为 down。/api/v1/health 为同一探针。"
/>

当数据库探活失败时，`status` 为 `degraded`，`db` 为 `down`。

## 产品、策略、权益与客户

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `POST` `GET` | `/products` | 创建 / 列表。列表支持 `limit`、`offset` |
| `GET` `PATCH` `DELETE` | `/products/{product_id}` | 读取、更新、删除 |
| `GET` | `/products/{product_id}/policies`、`/licenses`、`/machines`、`/users` | 产品下的关联列表 |
| `GET` `POST` | `/policies` | 列表 / 创建 |
| `GET` `PATCH` | `/policies/{policy_id}` | 读取、更新 |
| `POST` | `/policies/{policy_id}/publish` | 发布策略 |
| `DELETE` | `/policies/{policy_id}` | 归档策略 |
| `GET` `POST` | `/policies/{policy_id}/entitlements` | 策略权益 |
| `POST` `GET` | `/entitlements` | 创建 / 列表 |
| `GET` `PATCH` `DELETE` | `/entitlements/{entitlement_id}` | 读写 |
| `POST` | `/entitlements/{entitlement_id}/enable`、`/retire` | 启用或退役 |
| `POST` `GET` | `/customers` | 创建 / 列表 |
| `GET` `PATCH` `DELETE` | `/customers/{customer_id}` | 读写 |
| `POST` | `/customers/{customer_id}/ban`、`/unban` | 禁止或解禁 |

## 许可证

创建草稿（`product_id` 与 `policy_id` 必填）：

<EndpointSample
  method="POST"
  path="/api/v1/licenses"
  auth="管理员 JWT"
  request='{"product_id":"11111111-1111-1111-1111-111111111111","policy_id":"22222222-2222-2222-2222-222222222222","customer_id":"33333333-3333-3333-3333-333333333333","name":"Acme production"}'
/>

签发。当策略没有试用期且草稿也没有到期时间时，需要提供 `expires_at`：

<EndpointSample
  method="POST"
  path="/api/v1/licenses/{license_id}/issue"
  auth="管理员 JWT"
  request='{"expires_at":"2027-12-31T00:00:00Z"}'
/>

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/licenses` | 列表，见 [分页](/api/pagination) |
| `GET` `PATCH` | `/licenses/{license_id}` | 读取、更新 |
| `DELETE` | `/licenses/{license_id}` | 删除 |
| `POST` | `/licenses/{license_id}/revoke` | 吊销；`DELETE …/revoke` 为同义路径 |
| `POST` | `/licenses/{license_id}/suspend`、`/resume`、`/reinstate` | 暂停与恢复 |
| `POST` | `/licenses/{license_id}/renew` | 管理员续期，必填 `period_id` 与 `expires_at` |
| `POST` | `/licenses/{license_id}/rotate-key` | 管理员轮换许可证密钥；新密钥明文只返回一次 |
| `POST` | `/licenses/{license_id}/check-in` | 定期签到；请求体必须为空 |
| `POST` | `/licenses/{license_id}/validate` | 按 ID 在线校验 |
| `GET` | `/licenses/{license_id}/validate` | 快速校验 |
| `POST` | `/licenses/validate-by-key` | 按许可证密钥校验 |
| `POST` | `/licenses/lifecycle/reclaim` | 生命周期回收（运维） |
| `POST` | `/licenses/{license_id}/uses/increment`、`/decrement`、`/reset` | 用量计数 |
| `GET` `POST` | `/licenses/{license_id}/entitlements` | 许可证权益 |
| `GET` `POST` | `/licenses/{license_id}/users` | 关联用户 |
| `GET` `POST` | `/licenses/{license_id}/client-tokens` | 铸造或列出客户端令牌 |
| `GET` `POST` | `/licenses/{license_id}/tokens` | 令牌读写别名 |
| `GET` | `/licenses/{license_id}/tokens/{token_id}` | 读取单个令牌 |
| `DELETE` | `/licenses/{license_id}/client-tokens/{token_id}` | 吊销客户端令牌 |

签到成功示例：

<EndpointSample
  method="POST"
  path="/api/v1/licenses/{license_id}/check-in"
  status="200"
  auth="管理员 JWT 或适用的客户端令牌"
  request='{}'
  response='{"license_id":"44444444-4444-4444-4444-444444444444","checked_in":true,"state":"ACTIVE","checkin_interval_seconds":3600,"last_checkin_at":"2026-11-14T01:00:00Z","next_checkin_at":"2026-11-14T02:00:00Z","version":3}'
  note="请求体必须为空。未启用签到时仍返回 200，且 checked_in 为 false，时间字段为 null。"
/>

未启用签到时仍返回 200，且 `checked_in` 为 `false`，时间字段为 `null`。`DRAFT`、`SUSPENDED`、`REVOKED`、`RETIRED`、`EXPIRED` 不可签到。

## 设备激活与换机

激活（节点锁定）：

<EndpointSample
  method="POST"
  path="/api/v1/licenses/{license_id}/machines"
  status="201"
  auth="License Token"
  request='{"fingerprint":"device-stable-id","name":"studio-a"}'
  response='{"machine_id":"55555555-5555-5555-5555-555555555555","binding_id":"66666666-6666-6666-6666-666666666666","fingerprint":"device-stable-id","name":"studio-a","owner_id":null,"seats_occupied":1,"effective_max_seats":5,"idempotent":false,"overage":false,"machine_token":"lrm_mt_…"}'
  note="machine_token 仅在客户端令牌引导的首次成功时出现。响应形状为 MachineActivateOut。"
/>

请求还可包含可选的 `owner_id`、`group_id`、`fingerprint_components`、`cores`、`memory_bytes`、`disk_bytes`、`ip`、`hostname`、`platform` 与 `metadata`。若策略配置了资源上限，需要提供对应的测量值；这些值由客户端报告，不代表硬件可信证明。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/licenses/{license_id}/machines` | 列出绑定；默认包含隔离机器上的已释放绑定 |
| `GET` | `/licenses/{license_id}/machines/{machine_id}` | 读取单台机器 |
| `DELETE` | `/licenses/{license_id}/machines/{machine_id}` | 解绑 |
| `POST` | `/licenses/{license_id}/migrate-machine` | 原子换机，必填 `idempotency_key` |
| `GET` `POST` | `/machines` | 管理面列表 / 创建 |
| `GET` `PATCH` `DELETE` | `/machines/{machine_id}` | 读写 |
| `POST` | `/machines/{machine_id}/ping-heartbeat` | 机器心跳；`/ping` 为别名 |
| `POST` | `/machines/{machine_id}/reset-heartbeat` | 重置心跳（管理员；License Token 不可用） |
| `POST` | `/machines/{machine_id}/clone-signals` | 上报克隆信号 |
| `POST` | `/machines/{machine_id}/clear-quarantine` | 管理员解除隔离 |
| `POST` | `/machines/heartbeat-cull` | 手动触发心跳清理 |

换机请求示例：

<EndpointSample
  method="POST"
  path="/api/v1/licenses/{license_id}/migrate-machine"
  auth="管理员 JWT 或适用的客户端令牌"
  request='{"from_machine_id":"55555555-5555-5555-5555-555555555555","to_fingerprint":"new-device-fp","to_name":"laptop-2","idempotency_key":"unique-client-key"}'
  note="idempotency_key 必填。首次成功可返回新机 machine_token；使用同一幂等键重放不再返回明文。"
/>

首次成功可返回新机 `machine_token`；使用同一幂等键重放不再返回明文。

## 租约

<EndpointSample
  method="POST"
  path="/api/v1/licenses/{license_id}/leases"
  auth="License Token"
  request='{"fingerprint":"device-stable-id","name":"render-node"}'
  note="还可选 process_key、process_name 以及与激活相同的资源测量字段。响应（LeaseOut）包含 lease_id、machine_id、state、seq、last_heartbeat_at、expires_at、leases_open、effective_max_concurrent、idempotent，以及可能出现的一次性 machine_token。"
/>

还可选 `process_key`、`process_name` 以及与激活相同的资源测量字段。响应（`LeaseOut`）包含 `lease_id`、`machine_id`、`state`、`seq`、`last_heartbeat_at`、`expires_at`、`leases_open`、`effective_max_concurrent`、`idempotent`，以及可能出现的一次性 `machine_token`。

心跳：

<EndpointSample
  method="POST"
  path="/api/v1/leases/{lease_id}/heartbeat"
  auth="Machine Token"
  request='{"seq":2,"fingerprint":"device-stable-id"}'
  note="seq 必须大于当前值。fingerprint 可选，若提供则必须与租约机器一致。"
/>

`seq` 必须大于当前值。`fingerprint` 可选，若提供则必须与租约机器一致。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/licenses/{license_id}/leases` | 列表，默认不包含已关闭租约 |
| `DELETE` | `/leases/{lease_id}` | 释放 |
| `POST` | `/leases/reclaim` | 运维回收；可按 `license_id` 过滤 |

## 进程

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `POST` `GET` | `/processes` | 创建 / 列表 |
| `GET` `PATCH` `DELETE` | `/processes/{process_id}` | 读写 |
| `POST` | `/processes/{process_id}/ping` | 进程心跳 |
| `GET` `POST` | `/machines/{machine_id}/processes` | 按机器列出或创建 |
| `POST` | `/processes/heartbeat-cull` | 手动清理 |

## 在线校验

<EndpointSample
  method="POST"
  path="/api/v1/licenses/{license_id}/validate"
  status="200"
  auth="License Token 或 Machine Token"
  request='{"fingerprint":"device-stable-id","entitlements":["feature.a"]}'
  response='{"decision":"allow","allowed":true,"deny_code":null,"phase":"…","expired_access":false,"state":"ACTIVE","evaluated_at":"2026-11-29T12:00:00Z","authority_ends_at":"2027-12-31T00:00:00Z","effective_grace_ends_at":null,"checkin_required":false,"checkin_interval_seconds":null,"last_checkin_at":null,"next_checkin_at":null,"lookup":"license_id","license":{"id":"44444444-4444-4444-4444-444444444444","state":"ACTIVE","mode":"NODE_LOCKED","starts_at":null,"expires_at":"2027-12-31T00:00:00Z","trial_ends_at":null,"grace_ends_at":null},"occupancy":{"checked":true,"status":"held","mode":"NODE_LOCKED","fingerprint_matched":true,"machine_id":"55555555-5555-5555-5555-555555555555","seats_occupied":1,"effective_max_seats":5,"leases_open":0,"effective_max_concurrent":0},"entitlements":{"requested":["feature.a"],"granted":["feature.a"],"missing":[]},"usage":{},"overage":{"signaled":false,"codes":[],"dimensions":[]}}'
  note="decision 可为 allow、deny、grace 或 expired。即使判定为拒绝，HTTP 状态仍是 200，拒绝原因在 deny_code。"
/>

可选字段还包括 `machine_id`、`jti`、`usage`、`product`、`policy`、`environment`、`user`、`machine`、`fingerprints`、`components`、`checksum`、`version`。`entitlements` 区分大小写，最多 50 项。按密钥校验使用 `POST /licenses/validate-by-key`，并在同样的字段之外加上必填的 `license_key`。

响应形状为 `ValidateResponse`。`lookup` 为 `license_id` 或 `license_key`。

## 离线证与签名公钥

<EndpointSample
  method="POST"
  path="/api/v1/licenses/{license_id}/offline-certificates"
  auth="License Token 或 Machine Token"
  request='{"ttl_seconds":3600,"idempotency_key":"optional-client-key","allow_override":false}'
  note="ttl_seconds 若提供，必须大于 0 且不超过 604800（7 天）。产品面必须保持 allow_override=false。响应包含 certificate（含 alg、kid、iss、sub、iat、exp、entitlements、machine_constraints、sig，不含私钥）、顶层 kid / alg、account_id、license_id 与 idempotent_replay。"
/>

`ttl_seconds` 若提供，必须大于 0 且不超过 604800（7 天）。产品面必须保持 `allow_override=false`。

响应包含 `certificate`（含 `alg`、`kid`、`iss`、`sub`、`iat`、`exp`、`entitlements`、`machine_constraints`、`sig`，不含私钥）、顶层 `kid` / `alg`、`account_id`、`license_id` 与 `idempotent_replay`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/signing-keys` | 管理员列出元数据，不含公钥或私钥 |
| `GET` | `/signing-keys/current` | 当前密钥元数据，不含公钥 |
| `GET` | `/signing-keys/current/public` | 当前公钥；管理员或 LT/MT |
| `GET` | `/signing-keys/{kid}/public` | 按 kid 取公钥 |
| `POST` | `/signing-keys`、`/signing-keys/rotate` | 管理员创建或轮换；响应不含私钥 |
| `GET` | `/revocations`、`/revocations/status` | 吊销列表与状态 |

未知 kid 返回 `LRM_KEY_NOT_FOUND`。

## Webhook

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `POST` `GET` | `/webhooks` | 创建 / 列表 |
| `GET` `PATCH` `DELETE` | `/webhooks/{webhook_id}` | 读写 |
| `POST` | `/webhooks/{webhook_id}/rotate-secret` | 轮换共享密钥，明文只返回一次 |
| `POST` | `/webhooks/{webhook_id}/ping` | 管理端同步探测，不会排空正式投递队列 |
| `GET` | `/webhooks/{webhook_id}/deliveries`、`/webhook-deliveries` | 投递记录 |
| `GET` | `/webhook-events`、`/webhook-events/{event_id}` | 事件 |
| `POST` | `/webhook-events/{event_id}/retry` | 重试 |
| `GET` | `/webhook-public-keys/{account_id}/current` | 接收方读取当前 webhook 公钥，无需认证，须提供 `alg` |
| `GET` | `/webhook-public-keys/{account_id}/kids/{kid}` | 按 kid 读取 webhook 公钥 |

验签步骤见 [Webhook 对接](/integration/webhooks)。

## 发行与升级

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/releases/actions/upgrade` | 升级检查；查询参数 `product`、`platform`、`filetype`、`version`，可选 `channel`、`constraint` |
| `GET` | `/releases/{release_ref}/actions/upgrade` | 按发行引用的升级检查 |

有可用升级时返回 **303**（`Location` + JSON）；无升级返回 **204**。匿名调用在非 `OPEN` 分发策略下直接 204。对接说明见 [发行与升级](/integration/releases)。

