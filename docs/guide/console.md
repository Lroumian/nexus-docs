# 管理台功能

本文说明控制台中除许可证激活/校验主路径之外、已经落地的管理功能：团队成员、组、密钥池、导入/导出、审计与请求日志、指标、签名密钥、双因素认证、设置与默认权限、令牌、吊销记录。插件见 [插件系统](/guide/plugins)。

每节按「是什么 → 怎么用 → 进阶 → 组合」组织。字段以产品仓库当前实现为准。

设备与激活视图、机器文件、组件、进程、软件包、制品、引擎目录、开发者设置、搜索、许可证会话和账号找回见 [设备、组件、进程与分发](/guide/distribution)。

## 团队成员

控制台：`/team`。API：`/api/v1/team/members`。管理团队成员需要账户管理员。

### 是什么

团队成员是管理面登录用户，不是被授权的客户。角色：

| 角色 | 说明 |
| --- | --- |
| `account_admin` | 账户管理员 |
| `operator` | 操作员（创建成员时的默认角色） |
| `developer` | 开发者 |
| `sales_agent` | 销售 |
| `support_agent` | 支持 |
| `read_only` | 只读 |

状态：`active` 或 `disabled`。响应还包含 `permissions` 与 `second_factor_enabled`。

### 怎么用

1. 打开「团队」，创建成员。
2. 必填邮箱和初始密码。密码至少 12 个字符，且不超过 72 个 UTF-8 字节。
3. 选择角色；可选 `display_name` 与显式 `permissions`。
4. 把初始密码通过安全渠道交给对方，不要写入工单或仓库。

更新：`PATCH /team/members/{member_id}` 可改 `role`、`status`、`permissions`，至少提供一项。删除：`DELETE /team/members/{member_id}`。

### 进阶

- 角色与权限列表会一起校验；不能给角色配上该角色不允许的权限。
- 停用（`status=disabled`）用于收回登录，而不是删除审计痕迹。
- 控制台会显示方案允许的管理员数量提示；具体上限以你的账户方案为准，本文不写死数字。

### 组合

| 组合 | 说明 |
| --- | --- |
| 团队 + 插件权限 | 「插件权限授权」的授予对象来自已知团队成员或当前管理员。见 [插件系统](/guide/plugins)。 |
| 团队 + 双因素 | 成员列表可看到是否启用第二因素。 |
| 团队 + 部署管理员 | 插件安装、启用、Native 授予是部署管理员能力，不能用普通账户管理员角色代替。 |

## 组

控制台：`/groups`。API：`/api/v1/groups`。

### 是什么

组把客户、许可证和机器归到一起，并可设置上限：`max_users`、`max_licenses`、`max_machines`。还可有 `external_ref` 与 `metadata`。

### 怎么用

1. 创建组：`POST /groups`，必填 `name`。
2. 在组详情中查看限额、所有者与关系。
3. 把客户或许可证挂到组：`POST /groups/{group_id}/customers/{customer_id}`、`POST /groups/{group_id}/licenses/{license_id}`。
4. 添加所有者：`POST /groups/{group_id}/owners`，请求体 `customer_ids`，一次最多 100 个。控制台说明：所有者可在门户中管理该组。

删除组会解除关联的许可证和客户的组关联，操作不可撤销。

### 进阶

达到组上限时，创建客户、签发许可证或登记机器会被拒绝，并提示该组的用户、许可证或机器数量已达上限。

### 组合

| 组合 | 说明 |
| --- | --- |
| 组 + 许可证 | 许可证可带 `group_id`。列表过滤支持 `group` / `group_id`。 |
| 组 + 环境 | 组仍属于账户；若请求带环境头，可见性仍受环境规则约束。 |
| 组 + 客户禁用 | 客户被禁用与组上限是不同门闸，不要混为一谈。 |

## 密钥池

控制台：`/key-pools`。API：`/api/v1/key-pools`。

### 是什么

密钥池批量生成可领取的许可证密钥，并绑定一个产品与一个策略。创建字段：`name`、`product_id`、`policy_id`、`size`（1–1000）。

### 怎么用

1. 创建密钥池。
2. 创建响应会带明文 `keys`。控制台只显示这一次，关闭后不能再次查看。立即离线保存。
3. 领取：`POST /key-pools/{pool_id}/claim`，可选 `customer_id`。成功会签发一张新许可证，并返回密钥与许可证。
4. 池耗尽（`consumed >= total` 或状态 `exhausted`）后不能再领取。

详情里的密钥列表对每条只显示 `key_prefix`、状态、关联 `license_id` 与领取时间，不是完整密钥。

### 进阶

另有账户级密钥资源 `/api/v1/keys`：创建时提交指定的 `key`（8–1024 字符）和 `policy_id`。这与自动生成的密钥池不同，也不等于签名密钥。

### 组合

| 组合 | 说明 |
| --- | --- |
| 密钥池 + 策略 | 领取按池关联的策略签发。策略的模式、席位和认证策略会进入许可证快照。 |
| 密钥池 + 产品 | 池绑定产品；客户端校验时传入的产品 ID 应与该产品一致。 |
| 密钥池 + 导入 | 导入会创建新记录，不是从密钥池领取。不要用导入代替领取流程。 |

## 导入 / 导出

控制台：`/import-export`。API 前缀：`/api/v1/import-export`。

### 是什么

导出下载 JSON 快照。导入读取 JSON，创建产品、策略、客户、许可证。导入**创建新记录，不按 ID 去重**。

### 怎么用：导出

```http
GET /api/v1/import-export/export?resource=licenses
GET /api/v1/import-export/export/customers
```

`resource` 可为 `licenses`、`customers`、`policies`、`products`。控制台导出下拉目前只列出许可证和客户。

导出动作会写入审计事件 `data.export`。文件可能含客户联系方式与许可证元数据，按敏感数据保管。

若管理员凭证本身限定了环境，导出会把可见范围限制为该环境与默认环境（环境为空的旧数据仍可见）。不要假设一次导出一定包含账户下所有环境。

### 怎么用：导入

```http
POST /api/v1/import-export/import
```

请求体可含 `products`、`policies`、`customers`、`licenses`，以及 `dry_run`。API 默认 `dry_run: true`：校验并回滚，不提交。要真正写入，必须显式 `dry_run: false`。

限制：

- 单次最多 1000 条（四类合计）。超出返回 `LRM_IMPORT_LIMIT`。
- 控制台另限制文件不超过 5 MiB。
- 任一条错误则整批回滚，返回 `LRM_IMPORT_INVALID`，消息为 import failed; no changes were committed。
- 控制台会先做本地校验，再提供「校验」（dry run）和确认写入。确认框提示会写入数据并记录审计，无法一键回滚。

### 组合

| 组合 | 说明 |
| --- | --- |
| 导入 + 审计 | 成功提交的导入记录 `data.import`。 |
| 导入 + 产品/策略引用 | 控制台说明引用按名称或代码解析。解析失败会进入错误列表并整批失败。 |
| 导入 + 正式发证 | 先 dry run，再在测试环境导入，核对后再考虑正式环境。本文不提供旧授权平台的自动迁移保证。 |

## 审计事件与请求日志

| 控制台 | API |
| --- | --- |
| 事件日志 `/audit`、`/event-logs` | `GET /api/v1/audit-events`，别名 `/api/v1/event-logs` |
| 安全事件 `/security-events` | 同一审计事件源上的安全向筛选 |
| 请求日志 `/request-logs` | `GET /api/v1/request-logs`、`/api/v1/http-request-logs`；校验请求日志别名 `/validation-request-logs` |

### 事件日志怎么用

常用过滤（列表默认 `limit=50`，最大 200）：

- `event`：可重复，按事件名多选
- `resource_type`、`resource_id`
- `license_id`
- `actor`
- `request_id`
- `created_after`、`created_before`

点进详情查看单条事件。控制台提示：资源类型筛选按事件名前缀匹配；操作者按 payload 中的 actor/operator 过滤。

### 安全事件

安全事件页默认取吊销、权限、口令一类事件的子集；选定事件名后由后端精确过滤。它不是另一套独立存储的承诺，而是审计事件的筛选视图。

### 请求日志

HTTP 请求日志可按方法、状态码、IP、URL、请求方、资源与时间过滤。校验请求日志记录校验决策，可按 `license_id`、`decision`（`allow` / `deny` / `grace`）等过滤。

排查客户端“被拒绝”时：

1. 先看校验响应的 `deny_code`。
2. 再到请求日志核对是否到达服务、是否 401/429/5xx。
3. 到事件日志看管理员是否吊销、暂停或轮换了密钥。

日志会脱敏密钥类字段，但仍可能含业务标识。不要把完整许可证密钥当作检索词去扩散。

## 指标

控制台：`/dashboard` 或指标页。API 前缀：`/api/v1/analytics`。

已落地的读取包括：

- 用量 `GET /analytics/usage`
- 事件、请求、校验的 gauges 与 sparks
- 到期热力图 `GET /analytics/heatmaps/expirations`
- 排行榜 `GET /analytics/leaderboards/{metric}`

多数接口接受 `date[start]`、`date[end]`；部分接受 `license`。

控制台卡片包括 ALU、用户、许可证、设备。ALU 提示原文：活跃授权用户指最近 90 天内通过许可证或用户对象使用过产品的授权用户。到期热力图可选未来 30 / 60 / 90 天。

组合：指标用于运营观察，不是授权决策。客户端是否放行仍以在线校验或离线证为准。

## 签名密钥

API：`/api/v1/signing-keys`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/signing-keys`、`/signing-keys/current` | 元数据：kid、算法、是否当前。不含私钥，也不含公钥正文 |
| `GET` | `/signing-keys/current/public`、`/signing-keys/{kid}/public` | 公钥。未知 kid 为 `LRM_KEY_NOT_FOUND` |
| `POST` | `/signing-keys` | 创建签名密钥 |
| `POST` | `/signing-keys/rotate` | 轮换。查询参数 `revoke_client_tokens` 默认 false；为 true 时吊销账户内未吊销的 LT/MT |

响应从不返回私钥或封装后的私钥。

组合：

- 离线证按 `kid` 选公钥。轮换后保留旧 kid 的公钥，直到对应离线证过期。见 [离线检验](/integration/offline)。
- 轮换签名密钥与轮换**许可证密钥**（`POST /licenses/{id}/rotate-key`）不是同一操作。
- 若轮换时选择吊销客户端令牌，已分发的 LT/MT 会失效，客户端需要重新领取令牌。许可证密钥本身不因这一选项自动轮换。

## 双因素认证

控制台：安全页 `/security` 或账户安全。API：`/api/v1/me/second-factors`。

### 怎么用

1. 创建第二因素：`POST /me/second-factors`，请求体需要当前 `password`。
2. 尚未启用时，响应可包含设置用的 `secret` 与 `uri`，供认证器录入。启用之后不再返回这些设置材料。
3. 启用：`PATCH /me/second-factors/{factor_id}`，提交 `enabled: true` 与 `otp`（6–8 位）。
4. 停用同样走更新，并需要验证码。
5. 登录时若已启用，在 `POST /auth/login` 提供 `otp`。

客户/用户第二因素另有 `/users/{user_ref}/second-factors` 与 `/customers/{user_ref}/second-factors`。不要把管理员自己的第二因素和客户第二因素当成同一个对象。

### 组合

- 双因素 + 团队：成员输出含 `second_factor_enabled`。
- 双因素 + 登录失败：密码错误是 `LRM_AUTH_INVALID`。不要在客户端授权环路里重试管理登录。

## 设置与默认权限

| 控制台 | 内容 |
| --- | --- |
| 通用 `/settings` | 账户名称与 Slug、当前用户资料、门户主题 |
| 权限 `/permissions` | 为新建许可证与用户配置默认权限 |
| 安全 | 密码、令牌有效期只读展示、双因素 |

默认权限写入账户设置 `/api/v1/accounts/{account_id}/settings`。键包括 `default_license_permissions` 与 `default_user_permissions`。新建许可证若未显式传 `permissions`，使用该默认集；没有存储值时回退到平台默认。

账户资料还可包含 `auth_reject_expired_license_key`。默认关闭。开启后，过期许可证的密钥认证会在认证层以 401 `LRM_LIC_EXPIRED` 拒绝；已确认的 `RESTRICT_ACCESS` 是该认证门的例外。在线校验仍按校验决策返回，两者不要混用。

## 令牌

控制台：`/tokens`。API：`/api/v1/tokens`，以及许可证下的 `/licenses/{id}/client-tokens`。

- 管理员 API Token 与客户端 License Token / Machine Token 不是同一种凭证。
- 新令牌明文只在创建或轮换时显示一次。
- 可设置到期时间；未设置时控制台显示「永不」。
- 撤销后立即失效且不可恢复。另有 `POST /tokens/actions/revoke-all`。

组合：产品客户端不要使用管理员 API Token。激活后的 Machine Token 用于解绑和心跳，见 [认证](/api/authentication)。

## 吊销记录

控制台：`/revocations`。API：`GET /api/v1/revocations` 与 `GET /api/v1/revocations/status`。

页面展示 CRL 版本、保留条数，以及是否已从当前保留窗口重放基线（截断）。可按许可证 ID 查询吊销结果；可选 JTI 用于检查单张离线证书。

组合：离线客户端若要求吊销感知，需同步该列表后再本地验签。在线校验对吊销许可证给出 `deny_code=LRM_LIC_REVOKED`。详见 [离线检验](/integration/offline)。

## 计费与单点登录（边界）

控制台有「计费」页，API 有方案、账单与订阅动作。未配置支付网关时，相关调用会失败（例如 503，支付 API 未配置），不会假装已开通订阅。

登录页在后端报告 SSO 可用时才显示单点登录入口。未配置时该入口不渲染。本文不把计费或 SSO 写成许可证校验的前置条件。

## 管理功能之间的组合

| 场景 | 做法 |
| --- | --- |
| 给运营同事只读权限 | 团队成员角色选 `read_only`，不要给插件 Native |
| 批量预生成密钥再发给客户 | 密钥池创建并保存一次性明文 → 领取时绑定客户 → 客户端用该许可证密钥校验 |
| 迁移账户数据 | 导出 JSON → 导入先 `dry_run` → 看错误 → 再提交；导入不按 ID 去重 |
| 追查一次拒绝 | 校验 `deny_code` + 请求日志 + 事件日志 |
| 轮换离线签名 | 轮换签名密钥，分发新公钥，保留旧公钥直到旧离线证过期 |
| 插件功能页空白 | 先确认部署管理员已安装并启用，再确认账户管理员已授予插件声明权限。见 [插件系统](/guide/plugins) |
