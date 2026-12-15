# 设备、组件、进程与分发

本文补充控制台中已经落地、但此前文档只点名或没有单独说明的几类功能：设备与激活视图、机器文件检出、克隆信号与隔离、组件、进程、软件包、制品、发行状态、引擎与平台/架构/渠道目录、开发者设置、搜索、许可证会话和账号找回。

团队、组、密钥池、导入导出、日志、指标、签名密钥、双因素与设置见 [管理台功能](/guide/console)；插件见 [插件系统](/guide/plugins)。字段以产品仓库当前实现与运行中的 `/openapi.json` 为准。

## 设备与「激活」视图

控制台：设备 `/machines`，激活 `/activations`。两者是同一个设备浏览器：

- 「设备」列出账户下的机器记录。
- 「激活」只显示绑定状态为 `ACTIVE` 的机器，也就是当前占用席位的激活关系。这个筛选在前端完成。

### 是什么

机器由客户端上报的 `fingerprint` 识别，挂在某张许可证之下。机器可以关联许可证、产品、所有者、用户和组：

| 读取 | 路径 |
| --- | --- |
| 所属许可证 | `GET /api/v1/machines/{machine_id}/license` |
| 所属产品 | `GET /api/v1/machines/{machine_id}/product` |
| 所有者 / 用户 | `GET /api/v1/machines/{machine_id}/owner`、`/user` |
| 所属组 | `GET /api/v1/machines/{machine_id}/group`；`PATCH …/group` 可调整组 |

### 怎么用

1. 客户端通过激活接口登记机器，见 [激活与占用](/integration/activate)。
2. 在控制台「设备」里按产品、许可证、用户过滤，打开详情查看心跳时间、组件与进程。
3. 需要看“现在有哪些设备占着席位”时，打开「激活」。

### 进阶：签出签名机器文件

```http
POST /api/v1/machines/{machine_id}/actions/check-out
GET  /api/v1/machines/{machine_id}/check-out
```

- 可用管理员、License Token 或**这台机器自己的** Machine Token。
- 返回签名的机器文件（machine file），供断网设备本地保存。
- `ttl` 默认 30 天，最短 1 小时，最长 365 天。
- `include` 可附带关联数据；调用方必须具备对应的读取权限，否则被拒绝。
- `encrypt` 可选，用于加密机器文件。

### 进阶：克隆信号与隔离

```http
POST /api/v1/machines/{machine_id}/clone-signals
```

请求体带 `signals`（至少一个信号类型）、`threshold_n`（默认 2，1–32）和可选 `window_key`。同一信号类型重复上报不会增加计数。该机器累计记录的不同信号类型数达到 `threshold_n` 时，机器被标记为 `QUARANTINED`，其 `ACTIVE` 绑定被释放；许可证本身的状态不变。

隔离只能由管理员手动解除：`POST /api/v1/machines/{machine_id}/clear-quarantine`，结果为 `QUARANTINED → RELEASED`。对未隔离的机器调用会报错。

### 组合

| 组合 | 说明 |
| --- | --- |
| 设备 + 组 | 机器可以归入组，组的 `max_machines` 限制该组机器数。见 [管理台功能](/guide/console#组)。 |
| 设备 + 校验 | 隔离机器校验或激活时得到 `LRM_ACT_QUARANTINED`。 |
| 机器文件 + 离线证 | 机器文件是针对一台机器的签名文件；离线证是针对许可证的签名证书。两者都要本地验签，用途不同。见 [离线检验](/integration/offline)。 |

## 组件（Component）

控制台：`/components`。API：`/api/v1/components`。

### 是什么

组件是挂在某台机器下的子记录，有自己的名称和指纹，例如同一设备上的某个硬件模块或安装实例。组件的环境跟随该机器所属许可证的环境。

### 怎么用

1. 打开「组件」，新建。
2. 必填：组件名称、指纹、所属设备。
3. 创建成功记录审计事件 `component.created`，并可能投递同名 Webhook 事件。
4. 列表显示名称、指纹、设备、许可证与时间；可批量删除。

```http
POST /api/v1/components
```

```json
{
  "machine_id": "…",
  "name": "gpu-0",
  "fingerprint": "component-stable-id"
}
```

### 进阶：指纹唯一性

策略字段 `component_uniqueness_strategy` 决定组件指纹在什么范围内必须唯一，默认 `UNIQUE_PER_MACHINE`：

| 取值 | 唯一范围 |
| --- | --- |
| `UNIQUE_PER_MACHINE` | 同一机器内 |
| `UNIQUE_PER_LICENSE` | 同一许可证下的机器 |
| `UNIQUE_PER_POLICY` | 同一策略下的许可证 |
| `UNIQUE_PER_PRODUCT` | 同一产品下 |
| `UNIQUE_PER_ACCOUNT` | 整个账户 |

冲突返回 409 `LRM_COMPONENT_CONFLICT`；名称为空或指纹为空返回 422 `LRM_COMPONENT_INVALID`；设备不存在返回 404 `LRM_MACH_NOT_FOUND`。

### 组合

- 组件 + 策略：在策略上选定唯一性范围，再创建组件；范围越大，重复指纹越容易冲突。
- 组件 + 设备：先有机器，再登记组件。删除机器前先确认是否还需要这些组件记录。

## 进程（Process）

控制台：`/processes`。API：`/api/v1/processes`，以及 `POST /api/v1/machines/{machine_id}/processes`。

### 是什么

进程记录某台机器上正在运行的一个实例，用 `pid` 标识，并靠进程心跳维持“存活”。它用于限制并发运行的进程数，和席位、租约是不同维度。

### 怎么用

1. 客户端在机器下创建进程：`POST /api/v1/machines/{machine_id}/processes`，请求体 `pid`（必填）、可选 `interval`（秒）与 `metadata`。
2. 周期性心跳：`POST /api/v1/processes/{process_id}/ping`（别名 `/actions/ping`）。
3. 退出时删除进程：`DELETE /api/v1/processes/{process_id}`。
4. 控制台「进程」可按设备、许可证、用户、产品筛选；新建时必填 PID 并选择设备。

进程输出包含 `status`、`last_heartbeat_at`、`next_heartbeat_at`、`interval`。

### 进阶：进程数上限与租约范围

- 策略 `max_processes` 限制进程数；机器上的 `max_processes_override` 可单独覆盖。
- 策略 `process_leasing_strategy` 决定按什么范围计数：`PER_MACHINE`（默认）、`PER_LICENSE`、`PER_USER`。
- 超出上限返回 409 `LRM_PROCESS_LIMIT_EXCEEDED`。同一机器重复 `pid` 为 `LRM_PROCESS_PID_DUP`。机器没有关联许可证时为 `LRM_PROCESS_LICENSE_REQUIRED`。

### 进阶：清理死亡进程

`POST /api/v1/processes/heartbeat-cull` 是运维接口，扫描心跳超时的进程：

- 策略 `heartbeat_cull_strategy` 默认为 `DEACTIVATE_DEAD`：删除死亡进程。
- 设为 `KEEP_DEAD` 时保留死亡进程记录。
- 仍可复活的进程不会被删除。

### 组合

| 组合 | 说明 |
| --- | --- |
| 进程 + 席位/租约 | 席位限制设备数，租约限制浮动并发，进程限制运行实例数。三者可以同时生效。 |
| 进程 + 心跳策略 | 进程心跳与机器心跳是不同接口；不要用机器心跳代替进程心跳。 |
| 进程 + 校验 | 校验响应的超额信号里可能出现进程超额（`processes`）。 |

## 软件包、制品与发行

控制台：软件包 `/packages`，发行 `/releases`，制品 `/artifacts`。

### 是什么

- **软件包（Package）**：产品下的分发单元，可选引擎：`pypi`、`tauri`、`rubygems`、`npm`、`oci`、`raw`（二进制、压缩包等原始文件）。
- **发行（Release）**：某个产品的一个版本，状态 `DRAFT`、`PUBLISHED`、`YANKED`。创建时 `channel` 默认 `stable`，`status` 默认 `DRAFT`。
- **制品（Artifact）**：挂在发行下的文件。状态 `WAITING`、`PROCESSING`、`UPLOADED`、`FAILED`、`YANKED`。

### 怎么用

1. 在「软件包」创建软件包：选择产品，填写名称，选择引擎。
2. 创建发行：`POST /api/v1/releases`，必填 `product_id` 与 `version`，可带 `package_id`、`channel`。
3. 上传制品：`POST /api/v1/artifacts` 创建制品记录，响应 **303**，`Location` 指向 `PUT /api/v1/artifacts/{artifact_id}/upload`。向该地址 `PUT` 文件内容。超过账户上传大小上限时返回 413 `LRM_ARTIFACT_TOO_LARGE`。
4. 控制台提示：签名、校验和与元数据不能随上传写入，需要上传后在制品详情补充。
5. 发布发行：`POST /api/v1/releases/{release_ref}/actions/publish`，状态变为 `PUBLISHED`，记录 `release.published`。
6. 下架发行：`POST /api/v1/releases/{release_ref}/actions/yank`，状态变为 `YANKED`，其制品的发行状态同步更新。

草稿发行下的制品对没有目录管理权限的调用方表现为 404 `LRM_ARTIFACT_NOT_FOUND`。控制台删除制品是标记下架，文件不会从存储中硬删除。

### 进阶：下载票据

```http
POST /api/v1/releases/{release_ref}/artifacts/{artifact_ref}/actions/issue-download-ticket
POST /api/v1/artifacts/{artifact_id}/actions/issue-download-ticket
```

票据默认有效期 1 小时，最长 1 小时。客户端令牌需要 `release.download` 权限（或 `*`）。

### 引擎与目录

控制台 `/engines` 只列出账户中已经出现的引擎（引擎目录），没有新建入口。引擎对应的分发接口包括：

| 引擎 | 接口示例 |
| --- | --- |
| `pypi` | `GET /api/v1/engines/pypi/simple` |
| `tauri` | `GET /api/v1/engines/tauri/{package}` |
| `npm` | `/api/v1/engines/npm/-/npm/…` |
| `rubygems` | `/api/v1/engines/rubygems…` |
| `oci` | `/v2/…`（容器镜像 registry 协议） |
| `raw` | 按产品、发行与制品路径直接下载 |

### 进阶：包管理器客户端配置

所有引擎读取接口都要求认证，不支持匿名访问。可用的凭证：

- `Authorization: Bearer <管理员令牌、API Token 或客户端令牌>`。
- HTTP Basic，用户名为 `license`、密码为许可证密钥。只有该许可证的策略认证方式为 `LICENSE` 或 `MIXED` 时才接受。
- HTTP Basic，用户名为 `token`、密码为令牌。
- `Authorization: License <许可证密钥>`。
- 许可证会话。

配置示例（`<主机>` 为部署地址，凭证按上面选择）：

| 工具 | 配置 |
| --- | --- |
| pip | 索引为 `https://<主机>/api/v1/engines/pypi/simple/`。包页面中的文件链接指向制品下载地址。可以把 Basic 凭证写进索引 URL 的用户名和密码部分，例如用户名 `license`。 |
| Tauri 更新器 | 更新地址为 `https://<主机>/api/v1/engines/tauri/<软件包>?platform=<平台>&arch=<架构>&version=<当前版本>`，可选 `channel`、`constraint`。有更新时返回 `url`、`signature`、`version`、`pub_date`、`notes`；没有更新时返回 204。`constraint` 的规则与升级检查相同。 |
| npm | registry 为 `https://<主机>/api/v1/engines/npm/`。包元数据中的 `dist.tarball` 指向制品下载地址。`/engines/npm/-/npm/…` 下的请求返回 410，不提供发布等写操作。 |
| RubyGems | source 为 `https://<主机>/api/v1/engines/rubygems/`，提供 `specs.4.8.gz` 等索引和 gem 下载。 |
| OCI | registry 协议在 `/v2/…`，也可通过 `/api/v1/engines/oci/…` 访问，提供 manifest、blob 与 tags 列表。`GET /v2/` 本身不要求凭证；读取 manifest 与 blob 需要上面的凭证。 |
| raw | `GET /api/v1/engines/raw/<产品>/<发行>/<制品>` 直接下载；也可以在产品和发行之间加 `/@<软件包>` 限定软件包。 |

凭证的具体格式见 [认证](/api/authentication)。下载仍受发行状态、权益约束、过期窗口和 `release.download` 权限约束。

`/platforms`、`/arches`、`/channels` 是只读目录：发行制品关联了平台、架构或渠道之后，对应目录会自动收录条目。

### 组合

| 组合 | 说明 |
| --- | --- |
| 发行 + 升级检查 | 客户端升级检查只在已发布、可见的制品中挑选更高版本。见 [发行与升级](/integration/releases)。 |
| 发行 + 许可证权限 | 下载需要 `release.download`，升级检查需要 `release.upgrade`。 |
| 发行 + 过期 | 过期窗口对发行制品的判断见 [功能详解](/guide/features#_3-策略-policy)。 |
| 发行 + Webhook | 发布、下架会发出 `release.published` / `release.yanked` 事件。 |
| 软件包引擎 + 客户端包管理器 | 按引擎选择对应的索引地址配置 pip、npm 等工具；升级检查接口本身不走这些索引。 |

## 开发者设置

控制台：开发者 `/developers`（`/sdk` 重定向到这里）。

页面包含：

- **内部访问令牌**：与 [管理台功能](/guide/console#令牌) 中的令牌页同源。
- **开发者设置**：API 版本、账户保护、过期后租约上限。
- **公钥**：按算法展示账户公钥。
- **签名密钥**：当前签名密钥与历史，可轮换。

### API 版本

控制台说明：切换 API 版本会改变本账户请求的兼容语义，例如 1.3 及更早版本的策略参数别名。可选版本为 `1.0` 至 `1.8`，默认 `1.8`。

### 账户保护

账户的 `protected` 是**新建策略**时 `protected` 的默认值；单个策略或许可证仍可显式覆盖。受保护的许可证不允许用户类凭证修改，会返回 403 `LRM_LICENSE_PROTECTED`；管理员不受此限制。

### 过期后租约上限

`post_expiry_lease_max_horizon_at` 是账户级的绝对时间上限，只在已允许过期后访问的租约截止计算中与其它上限取最小值。留空表示不另设账户封顶。当前实现把 `ALLOW_ACCESS` / `MAINTAIN_ACCESS` 折成 `REVOKE_ACCESS`，因此设置这个上限**不会**让过期许可证在线校验放行。

### 组合

- 开发者设置 + 策略：账户保护只影响之后新建的策略默认值，不会回写已有策略。
- 签名密钥 + 离线证：轮换后按 `kid` 保留旧公钥，见 [离线检验](/integration/offline)。

## 搜索

```http
POST /api/v1/search
```

```json
{
  "type": "licenses",
  "query": { "name": "studio" },
  "op": "AND"
}
```

- 也可用 `meta` 包裹 `type`、`query`、`op`。
- `type` 支持产品、策略、许可证、机器、用户、发行、软件包、制品、组、权益、架构、平台、请求日志（单复数均可）。
- `op` 为 `AND` 或 `OR`，默认 `AND`。
- 字符串查询至少 3 个字符，否则 422 `LRM_SEARCH_QUERY_TOO_SHORT`。
- 类型非法为 `LRM_SEARCH_TYPE_INVALID`，缺少查询为 `LRM_SEARCH_QUERY_REQUIRED`，字段非法为 `LRM_SEARCH_FIELD_INVALID`。
- 结果分页 `limit` 默认 50，最大 200。

组合：搜索适合管理台检索；客户端授权判断仍以校验接口为准。

## 许可证会话

策略 `authentication_strategy=SESSION` 时，客户端可以用许可证密钥建立会话：

| 操作 | 路径 |
| --- | --- |
| 建立会话（仅许可证密钥引导） | `POST /api/v1/auth/license-sessions` |
| 读取当前会话 | `GET /api/v1/auth/license-sessions/current` |
| 重新签发 CSRF 密钥 | `GET /api/v1/auth/license-sessions/current/csrf` |
| 滑动空闲窗口 | `POST /api/v1/auth/license-sessions/current/renew` |
| 登出 | `POST /api/v1/auth/license-sessions/current/logout` |
| 管理员列出会话 / 吊销 | `GET /api/v1/licenses/{license_id}/license-sessions`、`POST …/{session_id}/revoke` |

策略不是 `SESSION` 时建立会话返回 401 `LRM_SESS_NOT_ALLOWED`。建立成功后通过 Cookie 携带会话；写操作需要 CSRF。

组合：会话适合浏览器式客户端。桌面或面板式长期后台进程通常使用 License Token、Machine Token 或 `Authorization: License`，见 [认证](/api/authentication)。

## 账号找回与密码

- `POST /api/v1/recover`：请求体 `meta.type=account` 与 `meta.email`。始终返回 204。只有配置了邮件服务，且邮箱对应至少一个状态为 active 的管理员（账户也须为 active）时才会发送找回邮件，因此不能用响应判断邮箱是否注册。
- `POST /api/v1/passwords`：发起密码重置，请求体含 `email`，可选 `account_slug` 与 `deliver`（默认 `true`）。`deliver=true` 且未配置邮件服务时返回 503 `LRM_EMAIL_NOT_CONFIGURED`。邮件已配置时，无论邮箱是否存在都返回 204；只有邮箱能唯一对应一个客户或管理员时才生成重置令牌并发送邮件。邮件中的链接指向门户的 `/reset-password` 页面。`deliver=false` 时不检查邮件配置，也不发送邮件。
- 客户密码：`/users/{user_ref}/actions/update-password`、`/users/{user_ref}/actions/reset-password`（`/customers/…` 为别名）。
- 管理员修改自己的密码：`POST /api/v1/me/password`。

找回邮件只列出该邮箱对应的、状态为 active 的账户名称和门户登录地址，不包含重置链接。它只统计状态为 active 的管理员。

组合：账号找回在未配置邮件时仍返回 204，只是不发邮件；密码重置在要求发送邮件但未配置邮件服务时返回 503。两者行为不同。运维应在部署时确认邮件服务。
