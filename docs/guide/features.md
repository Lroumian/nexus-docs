# 功能详解与组合用法

本文按「是什么 → 怎么用 → 进阶 → 与其它功能的组合」说明 Nexus / LRM Licensing **已经落地**的能力。字段与错误码以产品仓库当前实现与运行中的 `/openapi.json` 为准；未实现的行为不会在此承诺。

建议阅读顺序：先看 [核心概念](/guide/concepts) 建立对象关系，再回本文查具体功能；客户端对接见 [激活与占用](/integration/activate)、[校验与心跳](/integration/validate)、[离线检验](/integration/offline)、[发行与升级](/integration/releases)。

---

## 1. 环境（Environment）

### 是什么

环境是账户内的命名空间，用 `key`（如 `default`、`staging`）与可选的隔离策略区分资源。请求可用头：

```http
X-LRM-Environment: <environment-key-or-id>
```

管理面创建：`POST /api/v1/environments`，字段含 `key`、`name`、`isolation_strategy`（`ISOLATED` / `SHARED`）与可选 `permissions`。

### 怎么用

1. 控制台切换环境，或在管理 API 请求上带 `X-LRM-Environment`。
2. 创建产品、策略、许可证时落到目标环境（许可证可带 `environment_id`）。
3. 客户端校验若策略要求环境 scope，在 `validate` / `validate-by-key` 请求体传 `environment`（环境 key 或 UUID）。

### 进阶

- 默认环境 key 为 `default`；正式资源常可省略环境头，非默认环境应显式指定。
- 客户端令牌的环境范围由令牌自身决定，**不能**靠环境头越权访问其它环境。
- 列表与写入在管理面受环境头过滤；跨环境查不到对象时表现为 404 类隔离，而不是“告诉你在别的环境”。

### 组合

| 组合 | 行为 |
| --- | --- |
| 环境 + 产品 | 同一账户可在不同环境各建一套产品/策略，避免联调污染正式发证。 |
| 环境 + 校验 | 传错 `environment` → `deny_code=LRM_SCOPE_ENVIRONMENT_MISMATCH`；策略要求却未传 → `LRM_SCOPE_ENVIRONMENT_REQUIRED`。 |
| 环境 + 许可证密钥认证 | 使用 `Authorization: License …` 时，服务端会按许可证所属环境核对请求环境上下文。 |

---

## 2. 产品（Product）

### 是什么

产品标识可授权的软件或模块集合。创建：`POST /api/v1/products`。关联列表包括 `/products/{id}/policies`、`/licenses`、`/machines`、`/users`。

`distribution_strategy` 影响发行物可见性，常见取值包括 `LICENSED`（默认）、`OPEN`、`CLOSED`（以 schema 为准）。升级检查在匿名访问时，仅当产品为 `OPEN` 才可能返回升级；否则匿名得到 204。

### 怎么用（管理台 / API）

1. 创建产品并记下产品 UUID。
2. 在该产品下创建并发布策略。
3. 签发许可证时绑定 `product_id` 与 `policy_id`。
4. 客户端 `validate-by-key` 建议始终传 `product`，与许可证所属产品一致。

### 进阶

- 产品 ID 是客户端配置的一部分；换产品等于换授权边界。
- 发行、升级、制品下载都挂在产品之下，见 [发行与升级](/integration/releases)。

### 组合

| 组合 | 行为 |
| --- | --- |
| 产品 + 策略 | 策略必须属于该产品；签发后许可证冻结 `policy_snapshot`。 |
| 产品 + 校验 | 传错产品 UUID → `LRM_SCOPE_PRODUCT_MISMATCH`。 |
| 产品 + 升级 | `GET /releases/actions/upgrade?product=…&platform=…&filetype=…&version=…`。 |

---

## 3. 策略（Policy）

### 是什么

策略是规则模板。创建：`POST /api/v1/policies`；发布：`POST /policies/{id}/publish`。**已签发许可证读取的是签发时冻结的 `policy_snapshot`**，策略热更新不会改写既有证的快照。

核心字段（创建 schema 已落地）：

| 字段 | 含义 |
| --- | --- |
| `mode` | `NODE_LOCKED` 或 `FLOATING` |
| `strict` | 为 true 时，无设备上下文的校验也要求证上已有占用，否则 `LRM_ACT_NOT_BOUND` / `LRM_LEASE_NONE_HELD` |
| `max_seats` / `max_concurrent` | 节点锁定席位或浮动并发上限（对应模式必填 ≥1） |
| `max_transfers` / `transfer_window_days` / `transfers_unlimited` | 换机配额与窗口 |
| `duration` | 可选商业期限秒数（≥86400）；未设时签发常需显式 `expires_at` |
| `expiration_strategy` | `RESTRICT_ACCESS` / `REVOKE_ACCESS` / `MAINTAIN_ACCESS` / `ALLOW_ACCESS`。当前生效值见下方「进阶」：`MAINTAIN_ACCESS` / `ALLOW_ACCESS` 会被折成 `REVOKE_ACCESS` |
| `authentication_strategy` | `TOKEN`（默认）/ `LICENSE` / `MIXED` / `SESSION` / `NONE` |
| `require_heartbeat` / `heartbeat_duration` 等 | 机器心跳要求与清理/复活策略 |
| `grace_period_seconds` | 宽限秒数 |
| `trial_enabled` / `trial_duration_seconds` | 试用 |
| `max_offline_ttl_seconds` | 离线证 TTL 上限，默认且最大 7 天 |
| `rules` | 含 scope 开关等，例如 `require_fingerprint_scope`、`require_product_scope`、`checkin_interval_seconds` |

`scheme`（如 `ED25519_SIGN`）描述许可证密钥/签名方案类别；**不要**把它理解成“在线 JSON 校验响应自带 Ed25519 签名”。在线 `validate` 响应依赖 HTTPS 传输完整性，不是旧式响应签名协议。

### 怎么用

1. 按产品选择 `NODE_LOCKED`（固定设备）或 `FLOATING`（并发租约）。
2. 设定席位/并发、是否严格、是否要求指纹/产品 scope、过期策略。
3. 若客户端要用许可证密钥当 `Authorization: License …`，必须把 `authentication_strategy` 设为 `LICENSE` 或 `MIXED`，并确认策略创建/更新时的确认字段要求（`acknowledge_authentication_strategy`）。
4. 发布策略后再签发许可证。

### 进阶

- `TOKEN`：产品面用 License Token / Machine Token（`Bearer lrm_lt_…` / `lrm_mt_…`）。
- `LICENSE` / `MIXED`：允许许可证密钥头认证；`MIXED` 同时允许令牌路径。
- `SESSION`：启用许可证会话（Cookie / CSRF）路径，见会话相关 API；与面板式长期后台进程常见路径不同。
- `expiration_strategy` 的默认值是 `REVOKE_ACCESS`：到期且宽限已尽后拒绝访问。
- 策略字段**可以保存** `MAINTAIN_ACCESS` 或 `ALLOW_ACCESS`，但当前实现的 `effective_expiration_strategy` 会把这两项**一律折成** `REVOKE_ACCESS`，不论是否设置了 `post_expiry_access_effective`。因此在线校验在到期后给出 `decision=deny`、`deny_code=LRM_LIC_EXPIRED`，**不会**因为这两项变成 `decision=expired` 且 `allowed=true`。过期后放行仍待安全复审，不要把它写成已开放的能力。
- `RESTRICT_ACCESS` 只有在快照 `post_expiry_access_effective=true` 时才成为生效策略。在线校验会先暂缓过期拒绝以便继续检查后续门闸，最后仍写回 `deny_code=LRM_LIC_EXPIRED`。发行物的过期窗口检查是另一条路径：已确认的 `RESTRICT_ACCESS` 下，发行时间不晚于权威截止的制品可以不被该窗口拒绝；发行晚于截止则为 `LRM_REL_OUTSIDE_EXPIRY_WINDOW`。

### 组合

| 组合 | 行为 |
| --- | --- |
| 策略 + 许可证 | 签发时写入 `policy_snapshot`；续期等生命周期仍受快照与状态机约束。 |
| `strict` + 无指纹校验 | 未绑定时直接 `LRM_ACT_NOT_BOUND`，即使没传 fingerprint。 |
| `require_fingerprint_scope` + 指纹 | 未绑定 → `LRM_ACT_NOT_BOUND`；已绑其它设备 → `LRM_SCOPE_FINGERPRINT_MISMATCH`。 |
| 心跳策略 + 校验 | 可能 `LRM_ACT_HEARTBEAT_NOT_STARTED` / `LRM_ACT_HEARTBEAT_DEAD`。 |
| 签到规则 + 校验 | 逾期 → `deny_code=LRM_LIC_CHECKIN_REQUIRED`，需先 `POST …/check-in`。 |

---

## 4. 客户（Customer）

### 是什么

账户下的被授权方（控制台叫「用户」，路径 `/users`，`/customers` 会重定向过去）。客户不是管理台登录的团队成员；团队成员见 [管理台功能](/guide/console#团队成员)。

客户字段包括 `name`、`first_name`、`last_name`、`email`、`company`、`notes`、`external_ref`、`metadata`、`group_id`，以及客户角色 `role`：`user`（默认）、`admin`、`developer`、`read_only`、`sales_agent`、`support_agent`。

### 怎么用

1. 创建客户：`POST /api/v1/customers`。可选设置客户密码（6–128 字符）与 `permissions`。
2. 发证时绑定 `customer_id`。
3. 查看客户关联：`GET /customers/{id}/licenses`、`/products`、`/machines`。
4. 禁用：`POST /customers/{id}/ban`（别名 `/actions/ban`）；解除：`POST /customers/{id}/unban`。
5. 删除：`DELETE /customers/{id}`。没有许可证引用时硬删除（204）；仍有许可证引用时改为软禁用并返回 200 与客户内容。

校验请求可传 `user`（客户 ID 或邮箱）做 user scope。

### 进阶

- **客户权限**：创建或更新客户时可传 `permissions`。权限必须在该客户角色允许的范围内，否则 403 `LRM_AUTH_FORBIDDEN`。角色 `user` 与 `read_only` 只能使用各自的权限集合；`admin`、`developer`、`sales_agent`、`support_agent` 不受这一层角色集合限制。除 `account_admin` 与 `operator` 外，操作者不能授予自己没有的权限。客户未显式传 `permissions` 时，使用账户设置 `default_user_permissions`。
- **客户状态**：列表可按 `active`、`inactive`、`banned` 过滤。`ban` 会把状态置为 `disabled` 并记录禁用时间；`unban` 恢复。删除仍被许可证引用的客户时，结果同样是 `disabled`。
- **客户与组**：`GET /customers/{id}/group` 读取所属组，`PATCH /customers/{id}/group` 调整。加入组时若组设置了 `max_users` 且已满，返回 409 `LRM_GROUP_LIMIT_EXCEEDED`。
- **许可证的附加用户**：除许可证自身的 `customer_id` 外，还可以给许可证附加用户：`POST /licenses/{license_id}/users`，请求体 `{"customer_id": "…"}`；`GET /licenses/{license_id}/users` 列出；`DELETE /licenses/{license_id}/users` 解除，请求体是关系集合 `{"data": [{"type": "users", "id": "<客户 ID>"}]}`，一次 1–100 个。
- **客户密码与第二因素**：`/users/{user_ref}/actions/update-password` 需要 `old_password` 与 `new_password`；`/users/{user_ref}/actions/reset-password` 需要 `password_reset_token` 与 `new_password`。新密码至少 6 个字符，且不超过 72 个 UTF-8 字节。客户第二因素见 `/users/{user_ref}/second-factors`。这些与管理员自己的登录安全是不同对象。

### 组合

- 客户被禁用后，校验可给出 `deny_code=LRM_LIC_BANNED`（在决策路径中优先于部分状态码）。
- 与 `require_user_scope` 组合：缺省或错误用户 → `LRM_SCOPE_USER_*`。
- 客户 + 组：客户可带 `group_id`；组的 `max_users` 限制该组客户数。
- 客户 + 导入导出：客户是可导出的资源之一，见 [管理台功能](/guide/console#导入-导出)。
- 客户 + user scope：校验里的 `user` 必须是该许可证的 `customer_id` 对应客户，或通过 `/licenses/{id}/users` 附加的用户，并且客户环境与许可证环境兼容；否则 `LRM_SCOPE_USER_MISMATCH`。策略要求 user scope 却未传 `user` 时为 `LRM_SCOPE_USER_REQUIRED`。

---

## 5. 许可证（License）与密钥

### 是什么

许可证是「某产品 × 某策略」下的授权实例。状态包括 `DRAFT`、`TRIAL`、`ACTIVE`、`GRACE`、`SUSPENDED`、`EXPIRED`、`REVOKED`、`RETIRED`（见 [核心概念](/guide/concepts)）。

密钥材料：

- **许可证密钥（license key）**：签发后生成；管理台授权视图可展示完整密钥，列表里的短 `key_prefix` **不是**密钥。
- **License Token（`lrm_lt_`）**：管理员铸造，明文只返回一次。
- **Machine Token（`lrm_mt_`）**：激活/取租成功时一次性返回。

### 怎么用（管理面）

1. `POST /licenses` 创建草稿（必填 `product_id`、`policy_id`；可选 `customer_id`、`environment_id`、`expires_at`、`permissions`）。
2. `POST /licenses/{id}/issue` 签发；策略无试用且草稿无到期时需提供 `expires_at`。
3. 按需 `POST …/client-tokens` 铸造 LT，或在策略允许时把完整 license key 交给客户端安全存储。
4. 运维：`suspend` / `resume` / `reinstate`、`renew`、`revoke`、`rotate-key`。

### 客户端权限（permissions）

许可证带有权限字符串列表。默认集合来自账户设置 `default_license_permissions`，回退为平台默认（含 `license.read`、`license.validate`、`machine.create`、`machine.read` 等，**不含**部分管理向权限如 `account.read`）。创建/更新草稿时可显式传入 `permissions`。

产品客户端常见最小集：`license.read`、`license.validate`、`machine.create`、`machine.read`。需要解绑/心跳时再授予 `machine.delete`、`machine.heartbeat.ping` 等。升级下载另需 `release.upgrade` / `release.download` 等。

### 进阶

- `POST /licenses/{id}/rotate-key`：轮换许可证密钥；旧密钥立即失效；可选级联吊销该证的 LT/MT。
- `POST /licenses/{id}/renew`：**仅管理员**；必填业务幂等键 `period_id`，以及新的 `expires_at`（必须严格晚于 `max(当前截止, 现在)`）。
- 校验是只读的：通过校验 ≠ 已绑定、≠ 已续期、≠ 已签发离线证。

### 组合

| 组合 | 行为 |
| --- | --- |
| 密钥 + `validate-by-key` | 请求体带 `license_key`，无需 Authorization。 |
| 密钥 + `Authorization: License` | 仅当策略为 `LICENSE`/`MIXED`；用于激活等写路径。 |
| 吊销 + 校验 | `deny_code=LRM_LIC_REVOKED`（HTTP 200 决策）。用密钥认证访问写接口时，吊销证可直接 401。 |
| 过期 + 校验 | 通常 `LRM_LIC_EXPIRED`；与租约过期码 `LRM_LEASE_EXPIRED` 不同。 |
| 暂停 + 校验 | `LRM_LIC_STATE_INVALID`。 |

---

## 6. 机器、指纹与绑定（Machine / Binding）

### 是什么

机器由客户端采集的 **fingerprint**（1–255 字符）识别。账户内同一指纹复用同一机器记录。节点锁定下，**Binding** 表示许可证与机器的占用（`ACTIVE` / `RELEASED`）。

### 怎么用

激活：`POST /api/v1/licenses/{license_id}/machines`

```json
{
  "fingerprint": "device-stable-id",
  "name": "studio-a",
  "platform": "linux"
}
```

可选字段还包括 `hostname`、`ip`、`cores`、`memory_bytes`、`disk_bytes`、`fingerprint_components`、`metadata` 等。策略若配置了资源上限，需要提供对应测量值；这些值由客户端自报，**不是**硬件可信证明。

成功 `201`，形状含 `machine_id`、`binding_id`、`fingerprint`、`seats_occupied`、`effective_max_seats`、`idempotent`，以及可能出现的一次性 `machine_token`。

解绑：`DELETE /licenses/{id}/machines/{machine_id}`，需 **Machine Token**（LT 会 `LRM_AUTH_SCOPE_DENIED`）。

### 进阶：换机

席位满时不要「先解绑再激活」（会计入滚动窗口且可能失败）。应：

```http
POST /api/v1/licenses/{license_id}/migrate-machine
```

```json
{
  "from_machine_id": "…",
  "to_fingerprint": "new-device-fp",
  "idempotency_key": "unique-client-key"
}
```

`idempotency_key` 必填。可用管理员 JWT、本证 LT，或**旧机器**的 MT。`max_transfers=0` 且非无限换机时，客户端换机会得到 `LRM_ACT_TRANSFER_LIMIT`，应改为管理员处理。

### 组合

| 场景 | 典型结果 |
| --- | --- |
| 新证 + 指纹校验 | `allowed=false`，`deny_code=LRM_ACT_NOT_BOUND`，`occupancy.status=missing` → 引导激活 |
| 本机已绑定再校验 | `allowed=true`，`occupancy.status=held` |
| 它机已占用 + 指纹 scope | `LRM_SCOPE_FINGERPRINT_MISMATCH` |
| 席位耗尽再激活 | HTTP 409 `LRM_SEAT_EXHAUSTED` |
| 隔离机器 | `LRM_ACT_QUARANTINED`；需管理员 `clear-quarantine` |

---

## 7. 浮动租约（Lease）

### 是什么

`mode=FLOATING` 时用租约而不是席位绑定。交叉调用节点锁定 API 会 `LRM_LEASE_MODE_DENIED`。

### 怎么用

1. 取租：`POST /api/v1/licenses/{license_id}/leases`，请求体至少含 `fingerprint`，可带 `name`。策略设置了 CPU、内存或磁盘上限时，需要带 `cores`、`memory_bytes`、`disk_bytes`。`process_key` / `process_name` 可区分进程占用。
2. 保存响应中的 `lease_id` 与 `seq`。响应还包含 `machine_id`、`state`、`expires_at`、`leases_open`、`effective_max_concurrent`、`idempotent`，以及可能出现的一次性 `machine_token`。
3. 在 `expires_at` 之前续期：`POST /api/v1/leases/{lease_id}/heartbeat`，`seq` 必须严格大于服务端当前值。落后时返回 `LRM_LEASE_SEQ_STALE`，不要刷新本地到期时间。心跳里的 `fingerprint` 可选，但若提供必须与租约机器一致，否则 `LRM_LEASE_OWNER_MISMATCH`。
4. 退出：`DELETE /api/v1/leases/{lease_id}`。对已关闭租约再次释放是幂等成功。
5. 运维：`POST /api/v1/leases/reclaim` 回收过期租约，不是客户端主路径。

详见 [激活与占用](/integration/activate)。

### 进阶

- **租约时长**：策略规则 `lease_ttl_seconds` 决定租约 TTL，未设置时默认 300 秒。租约 `expires_at` 还会被宽限截止等期限上限截断。客户端心跳间隔应明显短于 TTL。
- **租约宽限**：心跳晚于 `expires_at` 时，若策略 `grace_period_seconds` 大于 0 且仍在租约宽限内，租约进入 `GRACE`，机器状态为 `HEARTBEAT_GRACE`，本次心跳仍可成功并把租约恢复为 `OPEN`。超过租约宽限则关闭租约并返回 `LRM_LEASE_EXPIRED`；已在 `GRACE` 的租约超过宽限返回 `LRM_LEASE_GRACE_EXPIRED`。
- **许可证期限与心跳**：许可证处于未开始或已过期阶段时，心跳可以成功返回，但**不会**续出新的 TTL，也不会把租约拉回 `OPEN`。到期后的拒绝以许可证期限为准。
- **幂等取租**：同一许可证、同一机器、同一进程键已有 `OPEN`/`GRACE` 租约时，再次取租返回已有租约，`idempotent=true`，不会多占一个并发名额。
- **并发已满**：没有可用并发时取租返回 409 `LRM_LEASE_POOL_FULL`。策略 `machine_leasing_strategy=PER_USER` 时按机器所有者分别计数；默认 `PER_LICENSE` 按许可证计数。
- **进程级租约**：策略规则 `process_leasing` 为 `{"enabled": true, "max_per_machine": N}` 时，同一机器可以按不同 `process_key` 持有多个租约，每台机器最多 N 个；超出返回 409 `LRM_LEASE_PROCESS_LIMIT`。未启用时 `process_key` 被忽略。
- **凭证**：取租可用管理员、License Token 或客户端凭证。心跳与释放只接受管理员或**该租约机器的 Machine Token**；用 License Token 调用返回 403 `LRM_AUTH_SCOPE_DENIED`。
- **资源上限**：策略设置了 CPU、内存或磁盘上限而请求超出时，返回 409 `LRM_ACT_RESOURCE_EXCEEDED`。机器已停用为 `LRM_ACT_DECOMMISSIONED`，被隔离为 `LRM_ACT_QUARANTINED`。
- **查看租约**：管理员可用 `GET /api/v1/licenses/{license_id}/leases` 列出某许可证的租约。`POST /api/v1/leases/reclaim` 仅管理员，可带 `license_id` 只回收该许可证的过期租约。

### 组合

- 租约过期且证仍有效 → `LRM_LEASE_EXPIRED`；证已到期 → 优先 `LRM_LIC_EXPIRED`。
- 与进程心跳、`max_processes` 等资源上限可叠加。
- 租约 + 校验：校验是只读的，不会取租或续租。浮动许可证校验时若没有持有租约，`strict` 策略下可为 `LRM_LEASE_NONE_HELD`。
- 租约 + 签到：签到逾期时租约心跳会被拒绝，应先签到。
- 租约 + 进程：租约限制并发占用，进程记录限制运行实例数，两者分别计数。

---

## 8. 在线校验（Validate）

### 是什么

权威、**只读**的决策命令。始终 HTTP 200（参数/认证/传输错误除外）。`decision` ∈ `allow` | `deny` | `grace` | `expired`；`allowed` 为 `decision != "deny"`。

路径：

- `POST /licenses/validate-by-key`（体含 `license_key`）
- `POST /licenses/{id}/validate`（需适用凭证）

响应关键字段：`decision`、`allowed`、`deny_code`、`phase`、`evaluated_at`、`authority_ends_at`、`license`、`occupancy`、`entitlements`、`usage`、`overage`。

### 怎么用

1. 选择入口：
   - 客户端只有许可证密钥：`POST /api/v1/licenses/validate-by-key`，请求体必填 `license_key`，可以不带 `Authorization`。
   - 客户端已有 License Token、Machine Token，或管理端排查：`POST /api/v1/licenses/{license_id}/validate`，带适用凭证。
2. 请求体按需要带上设备与 scope：

```json
{
  "fingerprint": "device-stable-id",
  "product": "11111111-1111-1111-1111-111111111111",
  "entitlements": ["feature.export"],
  "version": "1.4.0"
}
```

3. 读取响应：先看 `decision` 与 `allowed`，拒绝时按 `deny_code` 分支；再看 `occupancy.status`（`unchecked` / `held` / `missing`）、`entitlements.granted` / `missing`、`phase`、`authority_ends_at`、`next_checkin_at`。
4. 首次接入：校验 → 仅当 `deny_code=LRM_ACT_NOT_BOUND` 时调用激活 → 再校验，期望 `allowed=true` 且 `occupancy.status=held`。
5. 运行中周期复验。超时、连接失败、5xx、429 是传输问题，不是业务拒绝；429 时遵守 `Retry-After`。

校验**不**创建绑定、**不**续期、**不**签发令牌、**不**取租。

### 进阶

**请求字段**

| 字段 | 说明 |
| --- | --- |
| `fingerprint` | 单个指纹，1–255 字符 |
| `fingerprints` | 多个指纹，最多 100 个，配合指纹匹配策略 |
| `machine_id` / `machine` | 机器 UUID |
| `product` / `policy` | 产品或策略 UUID，用于 scope 核对 |
| `environment` | 环境 key 或 UUID |
| `user` | 客户 ID 或邮箱 |
| `components` | 组件指纹，最多 100 个 |
| `checksum` / `version` | 与该产品已发布、已上传的制品摘要或版本比对 |
| `entitlements` | 要检查的权益码，最多 50 个，区分大小写 |
| `jti` | 离线证书标识；命中吊销记录时 `LRM_CERT_REVOKED` |
| `usage` | 可选用量上下文 |
| `report` | 可选运行报告（服务器、系统、网卡、公网 IP、运行时信息），上限 32 KiB，不参与放行判断 |

**scope 开关**

策略 `rules` 中的 `require_environment_scope`、`require_product_scope`、`require_policy_scope`、`require_user_scope`、`require_machine_scope`、`require_fingerprint_scope`、`require_component_scope`、`require_checksum_scope`、`require_version_scope` 决定某个输入是否必填。缺少必填输入时返回对应的 `LRM_SCOPE_*_REQUIRED`；传入但不匹配时返回 `LRM_SCOPE_*_MISMATCH`。即使开关未打开，只要请求带了该输入，也会核对。

**多指纹与组件匹配**

传入多个指纹或组件时，策略规则 `machine_matching_strategy`（指纹）与 `component_matching_strategy`（组件）决定需要匹配多少个：

| 策略 | 需要匹配的数量 |
| --- | --- |
| `MATCH_ANY`（默认） | 至少 1 个 |
| `MATCH_TWO` | 至少 2 个 |
| `MATCH_MOST` | 至少一半（向上取整） |
| `MATCH_ALL` | 全部 |

只传一个值时始终要求这一个匹配。组件 scope 通常与指纹一起使用，用来识别同一台机器。

**版本与校验和 scope**

`checksum` 与制品 `digest` 比对，`version` 与制品版本比对。只匹配该产品下发行状态为 `PUBLISHED`、制品状态为 `UPLOADED` 的制品；产品 `distribution_strategy=CLOSED` 时不会匹配。发行落在许可证过期窗口之外，或不满足发行的权益约束时，也不算匹配，结果为 `LRM_SCOPE_CHECKSUM_MISMATCH` / `LRM_SCOPE_VERSION_MISMATCH`。

**快速校验**

`GET /api/v1/licenses/{license_id}/validate` 不带请求体，无法传指纹或 scope。产品集成请使用 POST。

**期限与决策**

- 宽限期内且没有其它拒绝原因时 `decision=grace`，`allowed=true`。
- 到期且宽限已尽时，当前实现返回 `decision=deny`、`deny_code=LRM_LIC_EXPIRED`，包括策略保存了 `MAINTAIN_ACCESS` / `ALLOW_ACCESS` 的情况。见 [策略](#_3-策略-policy) 的进阶说明。
- 签到逾期返回 `LRM_LIC_CHECKIN_REQUIRED`；许可证所属客户为 `disabled` 时返回 `LRM_LIC_BANNED`。

### 组合

| 组合 | 说明 |
| --- | --- |
| 校验 + 激活 | `LRM_ACT_NOT_BOUND` 是引导激活的信号；激活后再次校验确认 `held` |
| 校验 + 指纹 scope | 其它设备占用且启用指纹 scope 时为 `LRM_SCOPE_FINGERPRINT_MISMATCH`，不要当作未绑定去激活 |
| 校验 + 权益 | 请求的权益码不在许可证有效权益中 → `LRM_DEC_ENTITLEMENT_MISSING`；显式空数组 → `LRM_SCOPE_ENTITLEMENT_EMPTY` |
| 校验 + 客户 | `user` scope 与客户禁用，见 [客户](#_4-客户-customer) |
| 校验 + 签到 | 逾期先 `check-in`，再重试校验 |
| 校验 + 心跳 | 要求心跳但未开始 → `LRM_ACT_HEARTBEAT_NOT_STARTED`；心跳超时 → `LRM_ACT_HEARTBEAT_DEAD` |
| 校验 + 用量 | 硬用量超限 → `LRM_DEC_USAGE_EXCEEDED` |
| 校验 + 发行 | `version` / `checksum` 只匹配已发布制品；升级检查是另一条路径 |
| 校验 + 离线证 | 联网后复验；携带 `jti` 可检查单张离线证是否被吊销 |
| 校验 + 请求日志 | 管理台请求日志可按 `license_id`、`decision` 过滤，用于排查 |

更多对接细节见 [校验与心跳](/integration/validate)。

---

## 9. 签到、心跳与用量

这三件事都由服务端时钟判断，客户端不要用本地时间改写截止。

### 定期签到

策略规则 `checkin_interval_seconds` 启用签到。省略则关闭。已签发许可证使用签发时冻结的快照。

```http
POST /api/v1/licenses/{license_id}/check-in
```

请求体必须为空。成功时响应包含 `checked_in`、`last_checkin_at`、`next_checkin_at`。未启用签到时仍可能 200，但 `checked_in=false`。

逾期后，在线校验 `deny_code=LRM_LIC_CHECKIN_REQUIRED`。恢复方式是签到，不是续期，也不是心跳。`DRAFT`、`SUSPENDED`、`REVOKED`、`RETIRED`、`EXPIRED` 不可签到。

### 心跳

- 机器：`POST /api/v1/machines/{machine_id}/ping-heartbeat`（别名 `/ping`）。策略 `require_heartbeat` 时，未开始可为 `LRM_ACT_HEARTBEAT_NOT_STARTED`，超时为 `LRM_ACT_HEARTBEAT_DEAD`。
- 租约：`POST /api/v1/leases/{lease_id}/heartbeat`，`seq` 必须严格递增。
- 进程：`POST /api/v1/processes/{process_id}/ping`。

心跳维持的是占用存活，不是许可证续期。证到期后的码是 `LRM_LIC_EXPIRED`。

### 用量

`POST /licenses/{id}/uses/increment`、`decrement`、`reset` 调整用量计数。策略或许可证覆盖可设 `max_uses`。在线校验在硬用量超限时给出 `LRM_DEC_USAGE_EXCEEDED`。

Worker 负责心跳清理等后台任务，见 [Worker](/config/workers)。

### 组合

| 组合 | 说明 |
| --- | --- |
| 签到 + 校验 | 先签到成功，再重试校验 |
| 签到 + 续期 | 续期不重置 `next_checkin_at` |
| 心跳 + 过期 | 心跳不能让已到期许可证重新可用 |
| 用量 + 权益 | 用量超限与缺少权益是不同 `deny_code` |

---

## 10. 权益（Entitlement）

### 是什么

可复用能力码，控制台 `/entitlements`。创建 `POST /api/v1/entitlements` 需要 `product_id`、`code`、`name`。`code` 创建后不可修改。

状态：`DRAFT`、`ACTIVE`、`RETIRED`。

- `POST /entitlements/{id}/enable`：`DRAFT → ACTIVE`。
- `POST /entitlements/{id}/retire`：只能 `ACTIVE → RETIRED`。
- 已 `RETIRED` 的权益不能再更新（409 `LRM_ENT_RETIRED`）。

### 怎么用

1. 在产品下创建权益，得到 `DRAFT`。
2. 启用权益，使其成为 `ACTIVE`。只有 `ACTIVE` 的权益可以被挂到策略或许可证。
3. 挂到策略：`POST /api/v1/policies/{policy_id}/entitlements`；挂到许可证：`POST /api/v1/licenses/{license_id}/entitlements`。也可以读取或解除：`GET` / `DELETE` 对应路径。
4. 客户端校验时在请求体 `entitlements` 中列出要检查的权益码，最多 50 个，区分大小写。

### 进阶

- **有效权益怎么合并**：许可证的有效权益 = 其策略挂载的权益 + 许可证单独挂载的权益，只计算状态为 `ACTIVE` 的权益，按 `code` 去重。权益是按当前挂载关系读取的，不是签发时冻结的快照，因此给策略增删权益会影响使用该策略的已有许可证。
- **策略状态**：策略为 `ARCHIVED` 时不能再挂载权益（409 `LRM_POL_IMMUTABLE`）。
- **产品一致**：权益必须与策略或许可证属于同一产品，否则 409 `LRM_ENT_PRODUCT_MISMATCH`；非 `ACTIVE` 的权益不能挂载，409 `LRM_ENT_NOT_ACTIVE`。
- **锁定标记**：`GET /licenses/{license_id}/entitlements` 返回的每一项带 `locked`。当该权益同时也挂在许可证的策略上时 `locked=true`，表示它来自策略。
- **退役与删除**：`retire` 后权益不再计入有效权益，挂载关系不会自动恢复为可用。`DELETE /entitlements/{id}` 是硬删除，会同时解除它在策略、许可证和发行约束上的关联。需要保留记录时优先退役。
- **列表**：`GET /entitlements` 可按 `product_id`、`code`、`name`、`status`、`q` 过滤，响应头 `X-Total-Count` 给出总数。
- **客户端判断**：客户端只根据校验响应的 `allowed` 与 `entitlements.missing` 决定是否开放功能，不要在本地缓存一份“永久权益”。

### 组合

- 缺少所需权益 → `deny_code=LRM_DEC_ENTITLEMENT_MISSING`。
- 显式传空数组 → `LRM_SCOPE_ENTITLEMENT_EMPTY`。
- 响应中的 `entitlements.granted` / `missing` 供客户端展示，**不要**在本地重算授权。
- 权益 + 策略 + 许可证：许可证可以同时拥有策略挂载的权益和许可证单独挂载的权益；以校验响应为准。
- 权益 + 发行约束：发行可以按权益限制可下载的版本，见 [发行与升级](/integration/releases)。

---

## 11. 离线证与吊销列表

### 怎么用

1. 在线签发：`POST /api/v1/licenses/{license_id}/offline-certificates`，可用 LT、MT 或管理员凭证。请求可带 `ttl_seconds`（大于 0，不超过 7 天）与 `idempotency_key`。产品面保持 `allow_override=false`。
2. 客户端保存证书，按 `kid` 选择公钥：`GET /api/v1/signing-keys/current/public` 或 `GET /api/v1/signing-keys/{kid}/public`。
3. 本地验签：检查必填字段 → 找公钥 → Ed25519 验签规范 JSON → 比较 `iat` / `exp` → 单调时钟锚 → 吊销列表 → 权益与机器约束。
4. 需要吊销感知时同步 `GET /api/v1/revocations`。

没有“代客户端验签”的 HTTP 接口。针对单台机器的签名机器文件是另一条路径，见 [设备、组件、进程与分发](/guide/distribution#进阶-签出签名机器文件)。

详见 [离线检验](/integration/offline)。

### 进阶

- **TTL 如何确定**：请求的 `ttl_seconds` 最大 604800（7 天）。实际有效期取以下各项的最小值：请求 TTL、策略 `max_offline_ttl_seconds`、许可证剩余权威期限、到下一次签到截止的剩余时间。试用许可证按试用截止计算剩余期限。剩余期限已经用完时返回 `LRM_LIC_EXPIRED`。
- **幂等签发**：带同一个 `idempotency_key` 重试时返回原证书，`idempotent_replay=true`。同一键但请求内容不同返回 `LRM_CERT_IDEMPOTENCY_CONFLICT`；原证书已过期时重放返回 `LRM_CERT_EXPIRED`；原证书或其许可证已被吊销时重放返回 `LRM_CERT_REVOKED`。
- **内容来源**：默认由服务端按许可证与策略填充 `entitlements` 与 `machine_constraints`（模式、有效席位、有效并发）。`allow_override=true` 只对 `account_admin` 生效并写入审计，其它管理员为 403 `LRM_CERT_OVERRIDE_DENIED`。产品客户端必须保持 `false`。
- **签名许可证文件**：`POST /api/v1/licenses/{license_id}/check-out`（别名 `/actions/check-out`）签出签名的许可证文件，默认 TTL 30 天，可用管理员、License Token 或受限凭证。它与离线证书、机器文件是三种不同的签名产物，客户端要按各自格式验签。
- **吊销列表增量同步**：`GET /api/v1/revocations?since_version=<版本>` 返回 `crl_version` 大于该值的条目，`limit` 默认 100、最大 500；有后续页时用响应中的 `next_cursor` 作为 `cursor` 继续。`GET /api/v1/revocations/status?license_id=…&jti=…` 查询单张许可证或离线证的吊销状态。

### 组合

| 组合 | 说明 |
| --- | --- |
| 离线证 + 在线校验 | 离线窗内信任本地证；联网后应复验并同步吊销 |
| 离线证 + 签到 | 签到截止会截断离线证 TTL，避免离线证跨过下一次必须签到的时间 |
| 离线证 + 签名密钥轮换 | 证书带 `kid`；轮换后保留旧 `kid` 的公钥直到对应证书过期 |
| 离线证 + 权益 | 证书内的权益是签发时的快照；之后调整权益不会改写已签发的证书 |
| `scheme=ED25519_SIGN` | 作用于密钥/离线签名材料，不给在线 validate JSON 自动加签名字段 |

---

## 12. 发行与升级检查

### 怎么用（管理面）

1. 可选：在「软件包」创建软件包并选择引擎（`pypi`、`tauri`、`rubygems`、`npm`、`oci`、`raw`）。
2. 创建发行：`POST /api/v1/releases`，`product_id` 与 `version` 必填，`channel` 默认 `stable`，初始状态默认 `DRAFT`。
3. 上传制品：`POST /api/v1/artifacts` 返回 303，再向 `Location` 指向的上传地址 `PUT` 文件。
4. 发布：`POST /api/v1/releases/{release_ref}/actions/publish`。下架：`…/actions/yank`。

### 客户端升级检查

`GET /api/v1/releases/actions/upgrade`，查询参数 `product`、`platform`、`filetype`、`version`，可选 `channel`（默认 `stable`）、`constraint`。有升级时 **303**（`Location` + JSON 含 `current`/`next`/制品）；无升级 **204**。详见 [发行与升级](/integration/releases) 与 [设备、组件、进程与分发](/guide/distribution#软件包、制品与发行)。

### 进阶

- **发行权益约束**：`POST /api/v1/releases/{release_ref}/constraints`，请求体 `{"entitlement_id": "…"}`，给发行附加权益约束；也可按产品和版本使用 `/products/{product_id}/releases/{version}/constraints`。`GET` 列出约束，`DELETE …/constraints/{entitlement_id}` 解除一个，`DELETE …/constraints` 清空。许可证必须拥有该发行要求的**全部**约束权益，才能在升级检查、下载和校验的版本/校验和 scope 中使用这个发行。
- **渠道与标签**：发行的 `channel` 默认 `stable`。升级检查的 `channel` 按累积范围匹配：`stable` 只看 `stable`；`rc` 看 `stable`、`rc`；`beta` 看 `stable`、`rc`、`beta`；`alpha` 看 `stable`、`rc`、`beta`、`alpha`；`dev` 只看 `dev`。其它渠道名匹配不到任何发行。`tag` 是可选标签。
- **回溯发布时间**：创建发行时可给 `backdated`，必须是过去的时间，否则 422 `LRM_RELEASE_BACKDATED_INVALID`。过期窗口按发行时间判断时会用到它。
- **版本约束参数**：升级检查的 `constraint` 是悲观版本约束，可写作 `1`、`1.2`、`1.2.3`，前面也可以带 `~>`、`^`、`=` 等符号，符号本身不改变判断。规则如下：
  - 候选版本必须与约束同一主版本，因此不会跨主版本升级。
  - `constraint=1`：主版本为 1 的更高版本都可以。
  - `constraint=1.2`：主版本为 1 且次版本不低于 2 的更高版本。
  - `constraint=1.2.3`：主版本为 1、次版本等于 2、修订号不低于 3 的更高版本。
  - 格式无法解析时返回 400 `LRM_UPGRADE_CONSTRAINT_INVALID`。
  - `GET /releases/actions/upgrade`、`GET /releases/{release_ref}/actions/upgrade` 与 Tauri 更新源 `GET /engines/tauri/{package}` 使用同一套规则。无论是否传 `constraint`，候选版本都必须高于客户端当前版本。
- **下载票据**：`POST /api/v1/artifacts/{artifact_id}/actions/issue-download-ticket` 签发下载票据，默认且最长 1 小时，需要 `release.download` 权限。
- **状态**：草稿发行下的制品对没有目录管理权限的调用方表现为 404。下架（`yank`）后发行与其制品不再作为可分发版本。

### 组合

| 组合 | 说明 |
| --- | --- |
| 发行 + 权益 | 用发行约束把某个版本限定给拥有指定权益的许可证 |
| 发行 + 许可证权限 | 升级检查与下载分别需要 `release.upgrade`、`release.download` |
| 发行 + 校验 | 校验的 `version` / `checksum` 只匹配已发布且满足约束的制品 |
| 发行 + 产品分发策略 | `OPEN` 产品允许匿名升级探测；`LICENSED` / `CLOSED` 需要凭证 |
| 发行 + Webhook | 发布与下架产生 `release.published` / `release.yanked` 事件 |

与授权验证分离：即使升级未配置制品，激活/校验仍可独立联调。

---

## 13. Webhook

### 怎么用

1. `POST /api/v1/webhooks` 创建端点，保存只出现一次的共享密钥。控制台在「Webhook 端点」`/webhook-endpoints`。
2. 确保 Webhook Worker 在运行，否则队列中的事件不会投递。
3. `POST /webhooks/{id}/ping` 做同步连通性探测。
4. 接收方按 `X-LRM-Signature: v1=<hex>` 验签。签名内容是 `{timestamp}.{event_id}.{原始请求体}` 的 HMAC-SHA256；同时发送 `X-LRM-Timestamp`、`X-LRM-Event-Id`、`X-LRM-Webhook-Id`。接收方时间窗口为 ±300 秒。
5. 查看投递：`/webhooks/{id}/deliveries`；事件与尝试：`/webhook-events`。失败事件可 `POST /webhook-events/{event_id}/retry`。

### 进阶

- 单次投递最多 8 次尝试。失败后的退避依次为 1 分钟、5 分钟、15 分钟、30 分钟、1 小时、2 小时、4 小时、8 小时。
- 重试会使用新的时间戳和新签名，但 `event_id` 与请求体不变。接收方应按 `event_id` 去重。
- 轮换密钥：`rotate-secret`，立即替换接收方保存的密钥。

见 [Webhook](/integration/webhooks)。与许可证生命周期组合：吊销、签发等事件可用于你的业务系统同步，但**不能**代替客户端在线校验。

---

## 14. 推荐组合剧本

每个剧本按「配置 → 调用顺序 → 预期成功 → 失败分支」展开。示例中的 ID 与指纹都是占位符。所有业务拒绝都以响应里的 `decision` / `deny_code` 或 HTTP 错误码为准。

### A. 节点锁定桌面或面板（在线）

**配置**

1. 选择环境，或使用 `default`。
2. 创建产品，记下产品 UUID。
3. 创建 `NODE_LOCKED` 策略：设置 `max_seats`；按需要打开 `strict` 与 `rules.require_fingerprint_scope`；客户端若要用 `Authorization: License …`，把 `authentication_strategy` 设为 `LICENSE` 或 `MIXED`。
4. 发布策略。未发布的策略不能签发，返回 `LRM_POL_NOT_PUBLISHED`。
5. 创建许可证草稿，绑定 `product_id`、`policy_id`，可选 `customer_id`；确认客户端权限至少包含 `license.validate`、`machine.create`、`machine.read`。
6. 签发许可证，把完整许可证密钥或 License Token 交给客户端安全保存。

**调用顺序**

1. `POST /api/v1/licenses/validate-by-key`，请求体含 `license_key`、`product`、`fingerprint`。
2. 若返回 `deny_code=LRM_ACT_NOT_BOUND`：`POST /api/v1/licenses/{license_id}/machines`，请求体含同一 `fingerprint`。成功 `201`，保存 `machine_id`，若返回 `machine_token` 则只保存这一次。
3. 再次校验。
4. 运行期间周期复验；若策略要求机器心跳，按间隔调用 `POST /api/v1/machines/{machine_id}/ping-heartbeat`。
5. 退出登录或卸载时，如需释放席位：`DELETE /api/v1/licenses/{license_id}/machines/{machine_id}`，使用 Machine Token。

**预期成功**

- 激活后校验：`decision=allow`（宽限期为 `grace`），`allowed=true`，`occupancy.status=held`。
- 同一指纹重复激活是幂等的，不会重复占席位。

**失败分支**

| 现象 | 处理 |
| --- | --- |
| `LRM_SCOPE_PRODUCT_MISMATCH` | 客户端配置的产品 ID 不对，修正配置，不要激活 |
| `LRM_SCOPE_FINGERPRINT_MISMATCH` | 许可证已被其它设备占用；走剧本 D 换机，不要反复激活 |
| 激活返回 409 `LRM_SEAT_EXHAUSTED` | 席位已满；由用户在旧设备解绑，或管理员处理 |
| `LRM_LIC_CHECKIN_REQUIRED` | 先 `POST /licenses/{id}/check-in`，再校验 |
| `LRM_ACT_HEARTBEAT_NOT_STARTED` / `LRM_ACT_HEARTBEAT_DEAD` | 发送机器心跳后重试 |
| `LRM_LIC_EXPIRED` | 到期且宽限已尽；引导续期，心跳不能恢复 |
| `LRM_LIC_REVOKED` / `LRM_LIC_BANNED` | 已吊销或客户被禁用；停止使用并提示联系管理员 |
| `LRM_ACT_QUARANTINED` | 机器被隔离；需管理员 `clear-quarantine` |
| 超时、5xx、429 | 传输失败，不等于拒绝；退避重试，429 遵守 `Retry-After` |

### B. 浮动并发节点

**配置**

1. 创建 `FLOATING` 策略，`max_concurrent` 至少为 1。
2. 按需要设置 `rules.lease_ttl_seconds`（默认 300 秒）、`grace_period_seconds`、`machine_leasing_strategy`（`PER_LICENSE` 或 `PER_USER`）。
3. 同一机器要运行多个进程并分别占租约时，设置 `rules.process_leasing={"enabled": true, "max_per_machine": N}`。
4. 发布策略并签发许可证。

**调用顺序**

1. `POST /api/v1/licenses/{license_id}/leases`，请求体含 `fingerprint`；启用进程级租约时带 `process_key`。
2. 保存 `lease_id`、`seq`、`expires_at` 和一次性 `machine_token`。
3. 在 `expires_at` 之前用 Machine Token 调用 `POST /api/v1/leases/{lease_id}/heartbeat`，`seq` 每次递增。
4. 可选：用校验只读确认许可证状态；校验不会续租。
5. 退出时用 Machine Token 调用 `DELETE /api/v1/leases/{lease_id}`。

**预期成功**

- 取租成功，`leases_open` 不超过 `effective_max_concurrent`（允许软超额时以响应为准）。
- 心跳成功后 `expires_at` 顺延，`seq` 更新为请求值。
- 释放成功后并发名额归还；重复释放幂等成功。

**失败分支**

| 现象 | 处理 |
| --- | --- |
| 409 `LRM_LEASE_POOL_FULL` | 并发已满；等待其它节点释放，或稍后重试 |
| 409 `LRM_LEASE_PROCESS_LIMIT` | 该机器的进程租约已满 |
| 409 `LRM_LEASE_MODE_DENIED` | 对节点锁定许可证调用了租约接口，或反过来 |
| 心跳 409 `LRM_LEASE_SEQ_STALE` | `seq` 没有递增；改用服务端当前值加一，不要刷新本地到期时间 |
| 409 `LRM_LEASE_OWNER_MISMATCH` | 心跳里的指纹与租约机器不一致 |
| 409 `LRM_LEASE_EXPIRED` / `LRM_LEASE_GRACE_EXPIRED` | 租约已失效；重新取租 |
| 403 `LRM_AUTH_SCOPE_DENIED` | 用 License Token 调用了心跳或释放；改用 Machine Token |
| 409 `LRM_ACT_RESOURCE_EXCEEDED` | 上报的 CPU、内存或磁盘超出策略上限 |

### C. 可离线现场设备

**配置**

1. 节点锁定策略，按需要设置 `max_offline_ttl_seconds`（默认且最大 7 天）。
2. 若启用签到，设置 `rules.checkin_interval_seconds`；离线证 TTL 不会越过下一次签到截止。
3. 客户端内置或预先获取签名公钥，并按 `kid` 保存。

**调用顺序**

1. 在线完成剧本 A 的激活与校验。
2. `POST /api/v1/licenses/{license_id}/offline-certificates`，带 `ttl_seconds` 与 `idempotency_key`，`allow_override=false`。
3. 保存 `certificate`。
4. 离线时本地验签：字段 → `kid` 公钥 → Ed25519 签名 → `iat`/`exp` → 单调时钟锚 → 吊销缓存 → 权益与机器约束。
5. 恢复联网后：重新在线校验，并用 `GET /api/v1/revocations?since_version=…` 增量同步吊销列表；证书到期前重新签发。

**预期成功**

- 签发成功，证书 `exp - iat` 不超过请求 TTL、策略上限与剩余期限。
- 同一 `idempotency_key` 重试得到同一证书，`idempotent_replay=true`。
- 本地验签通过，且证书未过期、未被吊销。

**失败分支**

| 现象 | 处理 |
| --- | --- |
| 409 `LRM_LIC_EXPIRED` | 许可证没有可用于签发离线证的剩余期限 |
| `LRM_CERT_IDEMPOTENCY_CONFLICT` | 同一幂等键对应了不同请求；换新键 |
| 本地 `LRM_CERT_WRONG_KEY` | 没有该 `kid` 的公钥；联网获取 `GET /signing-keys/{kid}/public` |
| 本地 `LRM_CERT_VERIFY_FAILED` | 证书被篡改或序列化方式不一致 |
| 本地 `LRM_CERT_EXPIRED` | 离线证到期；联网重新签发 |
| 本地 `LRM_CERT_CLOCK_ROLLBACK` | 设备时钟回拨；要求联网校时 |
| 本地 `LRM_CRL_FETCH_FAILED` | `crl_mode=online` 下未能取得吊销列表；不能当作未吊销 |
| 本地 `LRM_CERT_REVOKED` | 证书或许可证已吊销；停止使用 |

### D. 换机

**配置**

- 策略 `max_transfers`、`transfer_window_days`、`transfers_unlimited` 决定客户端能否自行换机。`max_transfers=0` 且未设置无限换机时，客户端换机被拒绝。

**调用顺序（允许客户端换机）**

1. 在新设备上校验，得到 `LRM_SCOPE_FINGERPRINT_MISMATCH` 或激活时 409 `LRM_SEAT_EXHAUSTED`。
2. `POST /api/v1/licenses/{license_id}/migrate-machine`，请求体含 `from_machine_id`、`to_fingerprint`、`idempotency_key`。可用管理员、本证 License Token 或**旧机器**的 Machine Token。
3. 在新设备上校验，期望 `occupancy.status=held`。

**调用顺序（不允许客户端换机）**

1. 管理员在控制台解绑旧设备，或由管理员调用迁移。
2. 新设备重新走剧本 A 的激活。

不要「先解绑再激活」来代替迁移：这会分别计入解绑与激活，且在席位窗口内可能失败。

**预期成功**

- 迁移成功后，新指纹占用席位，旧绑定释放。
- 使用相同 `idempotency_key` 和相同请求重试，得到同一结果。

**失败分支**

| 现象 | 处理 |
| --- | --- |
| `LRM_ACT_TRANSFER_LIMIT` | 换机次数或窗口已用完；由管理员处理 |
| `LRM_IDEM_PAYLOAD_MISMATCH` | 同一幂等键用于了不同请求；换新键 |
| `LRM_IDEM_IN_FLIGHT` | 同一请求仍在处理；稍后用同一键重试 |
| `LRM_ACT_NOT_BOUND` | `from_machine_id` 当前没有有效绑定 |
| `LRM_MACH_NOT_FOUND` | 旧机器 ID 错误或不属于该许可证 |
| `LRM_ACT_QUARANTINED` / `LRM_ACT_DECOMMISSIONED` | 机器被隔离或停用，先由管理员处理 |

### E. 按权益区分功能版本

**配置**

1. 在产品下创建权益，例如 `code=feature.export`，得到 `DRAFT`。
2. `POST /entitlements/{id}/enable`，变为 `ACTIVE`。
3. 基础版策略不挂该权益；专业版策略 `POST /policies/{policy_id}/entitlements` 挂上它。
4. 个别客户需要额外功能时，对单张许可证 `POST /licenses/{license_id}/entitlements`。

**调用顺序**

1. 客户端启动某功能前调用校验，请求体 `entitlements: ["feature.export"]`。
2. 按 `allowed` 与 `entitlements.missing` 决定是否开放该功能。

**预期成功**

- 专业版或单独授予的许可证：`allowed=true`，`entitlements.granted` 含 `feature.export`，`missing` 为空。

**失败分支**

| 现象 | 处理 |
| --- | --- |
| `LRM_DEC_ENTITLEMENT_MISSING` | 许可证没有该权益；提示升级版本或联系管理员 |
| `LRM_SCOPE_ENTITLEMENT_EMPTY` | 客户端显式传了空数组；改为不传或传实际要检查的码 |
| 挂载时 409 `LRM_ENT_NOT_ACTIVE` | 权益仍是 `DRAFT` 或已 `RETIRED`；先启用 |
| 挂载时 409 `LRM_ENT_PRODUCT_MISMATCH` | 权益属于其它产品 |

之后从策略移除权益，使用该策略的已有许可证也会失去这项有效权益；已签发的离线证仍保留签发时的权益快照。

### F. 密钥池批量发放

**配置**

1. 准备已发布的策略与产品。
2. `POST /api/v1/key-pools`，`size` 为 1–1000。
3. 创建响应中的明文 `keys` 只出现一次，立即离线保存。

**调用顺序**

1. 需要发放时 `POST /api/v1/key-pools/{pool_id}/claim`，可选 `customer_id`。
2. 领取成功会签发一张新许可证，返回密钥与许可证。
3. 把该许可证密钥交给客户，客户端按剧本 A 或 B 使用。

**预期成功**

- 每次领取得到一张新许可证，池的已领取数加一。

**失败分支**

| 现象 | 处理 |
| --- | --- |
| 池已耗尽（`consumed >= total` 或状态 `exhausted`） | 不能再领取；创建新池 |
| 许可证所属组达到 `max_licenses` | 409 `LRM_GROUP_LIMIT_EXCEEDED`；调整组或上限 |

### G. 定期签到

**配置**

- 策略 `rules.checkin_interval_seconds` 设置签到间隔。已签发许可证使用签发时的快照。

**调用顺序**

1. 客户端周期校验，读取 `next_checkin_at`。
2. 到达签到时间或收到 `LRM_LIC_CHECKIN_REQUIRED` 时，调用请求体为空的 `POST /api/v1/licenses/{license_id}/check-in`。
3. 签到成功后重新校验。

**预期成功**

- 签到响应 `checked_in=true`，返回新的 `last_checkin_at` 与 `next_checkin_at`。

**失败分支**

| 现象 | 处理 |
| --- | --- |
| 未启用签到 | 可能仍返回 200，但 `checked_in=false` |
| 许可证为 `DRAFT`、`SUSPENDED`、`REVOKED`、`RETIRED`、`EXPIRED` | 不能签到；先处理许可证状态 |
| 续期后仍提示签到 | 续期不重置 `next_checkin_at`；仍需签到 |

### H. 按权益限制可升级版本

**配置**

1. 创建并启用更新权益，例如 `feature.updates`，挂到允许更新的策略或许可证。
2. 创建发行、上传制品并发布。
3. `POST /api/v1/releases/{release_ref}/constraints`，请求体 `{"entitlement_id": "<更新权益 ID>"}`。
4. 客户端凭证需要 `release.upgrade` 与 `release.download`。

**调用顺序**

1. `GET /api/v1/releases/actions/upgrade?product=…&platform=…&filetype=…&version=…&channel=stable`。
2. 收到 303 后按 `Location` 下载，并核对摘要。

**预期成功**

- 拥有全部约束权益的许可证：有更高版本时返回 303。

**失败分支**

| 现象 | 处理 |
| --- | --- |
| 204 | 没有更高版本，或缺少权限、权益，或匿名访问非 `OPEN` 产品；不能据此断定已是最新版 |
| 下载 403 `LRM_RELEASE_ENTITLEMENTS_MISSING` | 许可证缺少发行要求的权益 |
| 400 `LRM_UPGRADE_VERSION_INVALID` / `LRM_UPGRADE_CONSTRAINT_INVALID` | 版本或 `constraint` 格式不对 |

### I. 测试环境与正式环境隔离

**配置**

1. `POST /api/v1/environments` 创建测试环境，例如 `key=staging`。
2. 在测试环境中创建产品、策略并签发测试许可证。

**调用顺序**

1. 管理请求带 `X-LRM-Environment: staging`。
2. 策略要求环境 scope 时，客户端校验请求体带 `environment`。

**预期成功**

- 测试环境中的列表只显示该环境可见的资源，正式环境不受联调数据影响。

**失败分支**

| 现象 | 处理 |
| --- | --- |
| `LRM_SCOPE_ENVIRONMENT_REQUIRED` | 策略要求环境但请求未传 |
| `LRM_SCOPE_ENVIRONMENT_MISMATCH` | 传入环境与许可证所属环境不一致 |
| 跨环境读取表现为 404 | 确认环境头或令牌的环境范围 |

### J. 客户停用与恢复

**配置**

- 许可证绑定 `customer_id`，或通过 `/licenses/{id}/users` 附加用户。

**调用顺序**

1. 需要停止某客户的授权时 `POST /api/v1/customers/{customer_id}/ban`。
2. 客户端下一次校验。
3. 恢复时 `POST /api/v1/customers/{customer_id}/unban`，客户端再次校验。

**预期成功**

- 禁用后，该客户名下许可证的校验返回 `LRM_LIC_BANNED`。
- 解除禁用后，若没有其它拒绝原因，校验恢复为允许。

**失败分支**

| 现象 | 处理 |
| --- | --- |
| 删除客户返回 200 且状态为 `disabled` | 客户仍被许可证引用，只是被软禁用；其许可证校验同样会得到 `LRM_LIC_BANNED` |
| 删除客户返回 204 | 没有许可证引用，已硬删除 |

---

## 15. 管理台与插件

团队、组、密钥池、导入导出、审计、指标、签名密钥、双因素和默认权限见 [管理台功能](/guide/console)。插件市场、安装、签名校验、Native / Isolated、权限授权、schema 迁移和动态配置见 [插件系统](/guide/plugins)。设备与激活视图、机器文件、克隆隔离、组件、进程、软件包、制品、引擎目录、开发者设置、搜索、许可证会话与账号找回见 [设备、组件、进程与分发](/guide/distribution)。

---

## 刻意不承诺的内容

- 旧面板加密协议、响应签名、防重放与 Nexus 在线 JSON **不兼容**；不能只改服务器地址。
- 未在本文列出的 EE/厂商专有能力、未落地的管理面筛选器、以及仍标为草案且未实现的设计稿行为。
- 生产安全验收完成状态：文档契约已落地 ≠ 你的部署已通过验收。
