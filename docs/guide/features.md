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

### 组合

- 客户被禁用后，校验可给出 `deny_code=LRM_LIC_BANNED`（在决策路径中优先于部分状态码）。
- 与 `require_user_scope` 组合：缺省或错误用户 → `LRM_SCOPE_USER_*`。
- 客户 + 组：客户可带 `group_id`；组的 `max_users` 限制该组客户数。
- 客户 + 导入导出：客户是可导出的资源之一，见 [管理台功能](/guide/console#导入-导出)。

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

### 组合

- 租约过期且证仍有效 → `LRM_LEASE_EXPIRED`；证已到期 → 优先 `LRM_LIC_EXPIRED`。
- 与进程心跳、`max_processes` 等资源上限可叠加。

---

## 8. 在线校验（Validate）

### 是什么

权威、**只读**的决策命令。始终 HTTP 200（参数/认证/传输错误除外）。`decision` ∈ `allow` | `deny` | `grace` | `expired`；`allowed` 为 `decision != "deny"`。

路径：

- `POST /licenses/validate-by-key`（体含 `license_key`）
- `POST /licenses/{id}/validate`（需适用凭证）

响应关键字段：`decision`、`allowed`、`deny_code`、`phase`、`evaluated_at`、`authority_ends_at`、`license`、`occupancy`、`entitlements`、`usage`、`overage`。

### 怎么用 / 进阶 / 组合

见 [校验与心跳](/integration/validate)。要点：

- 校验**不**创建绑定、**不**续期、**不**签发令牌。
- 首次接入推荐：`validate-by-key` → 仅当 `LRM_ACT_NOT_BOUND` 时激活 → 再校验确认 `held`。
- 不要把超时/5xx/429 与明确 `deny_code` 混为一谈。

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

与在线校验组合：离线窗内信任本地证；联网后应复验并同步吊销。`scheme=ED25519_SIGN` 作用于密钥/离线签名材料，不给在线 validate JSON 自动加签名字段。

---

## 12. 发行与升级检查

### 怎么用（管理面）

1. 可选：在「软件包」创建软件包并选择引擎（`pypi`、`tauri`、`rubygems`、`npm`、`oci`、`raw`）。
2. 创建发行：`POST /api/v1/releases`，`product_id` 与 `version` 必填，`channel` 默认 `stable`，初始状态默认 `DRAFT`。
3. 上传制品：`POST /api/v1/artifacts` 返回 303，再向 `Location` 指向的上传地址 `PUT` 文件。
4. 发布：`POST /api/v1/releases/{release_ref}/actions/publish`。下架：`…/actions/yank`。

### 客户端升级检查

`GET /api/v1/releases/actions/upgrade`，查询参数 `product`、`platform`、`filetype`、`version`，可选 `channel`（默认 `stable`）、`constraint`。有升级时 **303**（`Location` + JSON 含 `current`/`next`/制品）；无升级 **204**。详见 [发行与升级](/integration/releases) 与 [设备、组件、进程与分发](/guide/distribution#软件包、制品与发行)。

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

### A. 节点锁定桌面/面板（在线）

1. 管理面：环境 → 产品 → `NODE_LOCKED` 策略（按需 `strict`、指纹 scope、`authentication_strategy`）→ 签发许可证并配置权限。
2. 客户端：安全保存 license key 或 LT。
3. `validate-by-key(product, fingerprint)`。
4. 仅 `LRM_ACT_NOT_BOUND` → `POST …/machines` → 再校验至 `held`。
5. 周期复验；处理过期、吊销、指纹不匹配、网络失败分支。

### B. 浮动渲染节点

策略 `FLOATING` → 取租 → 心跳 `seq` → 退出释放；校验只读确认占用。

### C. 可离线现场设备

在线激活/校验通过后签发离线证 → 本地验签 → 周期性联网复验 + CRL。

### D. 换机

单设备且 `max_transfers=0`：管理员在控制台解绑或代为 migrate。  
允许换机：客户端走 `migrate-machine` + 幂等键，禁止 unbind+activate。

---

## 15. 管理台与插件

团队、组、密钥池、导入导出、审计、指标、签名密钥、双因素和默认权限见 [管理台功能](/guide/console)。插件市场、安装、签名校验、Native / Isolated、权限授权、schema 迁移和动态配置见 [插件系统](/guide/plugins)。设备与激活视图、机器文件、克隆隔离、组件、进程、软件包、制品、引擎目录、开发者设置、搜索、许可证会话与账号找回见 [设备、组件、进程与分发](/guide/distribution)。

---

## 刻意不承诺的内容

- 旧面板加密协议、响应签名、防重放与 Nexus 在线 JSON **不兼容**；不能只改服务器地址。
- 未在本文列出的 EE/厂商专有能力、未落地的管理面筛选器、以及仍标为草案且未实现的设计稿行为。
- 生产安全验收完成状态：文档契约已落地 ≠ 你的部署已通过验收。
