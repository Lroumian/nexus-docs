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
| `expiration_strategy` | `RESTRICT_ACCESS` / `REVOKE_ACCESS` / `MAINTAIN_ACCESS` / `ALLOW_ACCESS` |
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
- `expiration_strategy=REVOKE_ACCESS`：到期后拒绝访问（默认）。`MAINTAIN_ACCESS` / `ALLOW_ACCESS` 可使校验 `decision` 变为 `expired` 且 `allowed=true`（仍带 `expired_access`）；上线前必须按产品安全策略单独验收，不要默认打开。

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

账户下的被授权方。`POST /api/v1/customers` 创建；可 `ban` / `unban`。

### 怎么用

发证时可绑 `customer_id`。校验可传 `user`（客户 ID 或邮箱）做 user scope。

### 组合

- 客户被禁用后，校验可给出 `deny_code=LRM_LIC_BANNED`（在决策路径中优先于部分状态码）。
- 与 `require_user_scope` 组合：缺省或错误用户 → `LRM_SCOPE_USER_*`。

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

1. `POST /licenses/{id}/leases` 取租（`fingerprint` 等）。
2. `POST /leases/{id}/heartbeat`，`seq` 必须严格大于服务端当前值。
3. `DELETE /leases/{id}` 释放。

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

| 能力 | 接口 | 说明 |
| --- | --- | --- |
| 定期签到 | `POST /licenses/{id}/check-in`（空体） | 策略 `checkin_interval_seconds` 启用后，逾期校验 `LRM_LIC_CHECKIN_REQUIRED` |
| 机器心跳 | `POST /machines/{id}/ping-heartbeat`（`/ping` 别名） | 策略 `require_heartbeat` 时 |
| 租约心跳 | `POST /leases/{id}/heartbeat` | 浮动模式 |
| 进程心跳 | `POST /processes/{id}/ping` | 进程占用 |
| 用量 | `POST …/uses/increment` 等 | 受 `max_uses` 等约束；校验可 `LRM_DEC_USAGE_EXCEEDED` |

Worker 负责心跳清理等后台任务，见 [Worker](/config/workers)。

---

## 10. 权益（Entitlement）

### 是什么

可复用能力码，可挂到策略或许可证。校验请求可带最多 50 个 `entitlements`（区分大小写）。

### 组合

- 缺少所需权益 → `deny_code=LRM_DEC_ENTITLEMENT_MISSING`。
- 显式传空数组 → `LRM_SCOPE_ENTITLEMENT_EMPTY`。
- 响应中的 `entitlements.granted` / `missing` 供客户端展示，**不要**在本地重算授权。

---

## 11. 离线证与吊销列表

在线签发 `POST /licenses/{id}/offline-certificates`，客户端**本地**验签；无“代验签”HTTP 接口。公钥：`GET /signing-keys/current/public`。吊销同步：`GET /revocations`。详见 [离线检验](/integration/offline)。

与在线校验组合：离线窗内信任本地证；联网后应复验并同步吊销。`scheme=ED25519_SIGN` 作用于密钥/离线签名材料，不给在线 validate JSON 自动加签名字段。

---

## 12. 发行与升级检查

`GET /api/v1/releases/actions/upgrade`，查询参数 `product`、`platform`、`filetype`、`version`，可选 `channel`（默认 `stable`）、`constraint`。有升级时 **303**（`Location` + JSON 含 `current`/`next`/制品）；无升级 **204**。详见 [发行与升级](/integration/releases)。

与授权验证分离：即使升级未配置制品，激活/校验仍可独立联调。

---

## 13. Webhook

出站事件需验签后再授信。见 [Webhook](/integration/webhooks)。与许可证生命周期组合：吊销、签发等事件可用于你的业务系统同步，但**不能**代替客户端在线校验。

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

## 刻意不承诺的内容

- 旧面板加密协议、响应签名、防重放与 Nexus 在线 JSON **不兼容**；不能只改服务器地址。
- 未在本文列出的 EE/厂商专有能力、未落地的管理面筛选器、以及仍标为草案且未实现的设计稿行为。
- 生产安全验收完成状态：文档契约已落地 ≠ 你的部署已通过验收。
