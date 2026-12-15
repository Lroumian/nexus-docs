# 插件系统

Nexus 控制台内置插件管理：插件市场、已安装插件、权限授权、官方索引验签、schema 迁移，以及 Dynamic Values 的宿主管理页「动态配置」。插件 API 前缀为 `/api/v1/plugins`。

本文按当前产品仓库实现描述。插件系统仍在持续开发；以下只写已经落地的控制台操作与路由行为。

## 角色：部署管理员与账户管理员

插件的“安装可执行代码”和“账户内授权”是两件事。

| 操作 | 谁可以做 |
| --- | --- |
| 官方索引验签、入库、安装、启用、停用、恢复、卸载、导出/恢复、schema 迁移、Native 授予、Provider 绑定 | **部署管理员** |
| 查看声明权限，给团队成员或管理员授予/撤销 `plugin.<plugin-id>.*` | **账户管理员**（部署管理员若也是账户管理员，同样可以） |
| 调用插件业务路由（例如 Dynamic Values 的数据集接口） | 部署管理员或账户管理员；部分路由还接受经核心校验的 License / Machine 客户端。不能借此安装、迁移或改权限 |

控制台原文：已安装插件仅部署管理员可启停；账户管理员即使拥有全部账户权限也不能启用可执行代码。账户管理员不能授 Native 或绑定 Provider。

## 插件市场

控制台路径：`/plugins/marketplace`。页面说明为三源统一目录：

1. **已验签官方索引**：官方徽章只来自已验签官方索引。索引未验签时，官方包不可安装或启用，任何来源都不会因此绘制官方徽章。
2. **GitHub Topic 发现**：只读目录，主题为 `nexus-plugins`。结果默认未审阅，不能直接安装或执行。发现结果不是执行许可。
3. **本地 / 私有包**：可上传离线包入库。私有源没有官方徽章。

### 官方索引验签

市场页有「官方索引验签（仅部署管理员）」：

1. 粘贴或上传官方索引 envelope JSON。
2. 若内容含私钥材料，控制台会拒绝，并提示只接受已签名的公开官方索引。
3. 点击「验签官方索引」。对应 `POST /api/v1/plugins/official-index/verify`。
4. 成功后显示已验签、摘要和条目数。之后，只有索引内匹配的签名包才可按官方规则安装。

### 入库不等于安装

本地上传区可选择来源：官方（须匹配已验签索引）、社区、本地/私有。按钮是「入库（不执行）」。

- 未签名包须先做明文风险确认才能入库。
- 未签名包不能进入可执行批准。
- 入库成功只表示包已存储。安装须到详情页由部署管理员审阅并批准。

### 详情页批准安装

详情路由：`/plugins/packages/{digest}`。

详情页展示版本、内容摘要、宿主指定的安装规则、兼容性、能力声明、签名状态。安装规则与签名状态由宿主指定，包内字段不能覆盖。

批准步骤：

1. 审阅权限与来源规则。
2. 勾选确认：部署管理员已审阅，并明确批准将该包安装到本部署。社区包默认 Isolated；达不到 Isolated 则只可入库不可执行。官方身份不是额外运行权限。
3. 点击「部署管理员批准安装」。对应 `POST /api/v1/plugins/packages/{digest}/install`。
4. 安装成功后**不会自动启用**。到「已安装插件」手动启用。更新也仅手动，不会自动升级。

相关只读接口：`GET /plugins/packages/{digest}/review`、`GET /plugins/catalog`、`GET /plugins/official-index`、`GET /plugins/discover/github`。

## 已安装插件：启用、停用、日志、恢复

控制台路径：`/plugins/installed`。

每一行显示插件 ID、版本、摘要前缀，以及：

- 运行状态 `run_state` 与期望状态 `desired_state`
- 运行时 `runtime_mode`（默认 `isolated`）
- 若为 Native，会标注「Native 无强制隔离」
- `last_error`（若有）

行内操作：

| 按钮 | 作用 |
| --- | --- |
| 启用 | `POST /plugins/instances/{plugin_id}/enable` |
| 停用 | `POST /plugins/instances/{plugin_id}/disable` |
| 运行 schema 迁移 | `POST /plugins/instances/{plugin_id}/schema-migrations/run`，请求体 `{"confirm": true}` |
| 查看日志 | `GET /plugins/instances/{plugin_id}/logs` |
| 详情 | 打开包详情 |

页面下方「可用更新（仅手动）」列出可审阅的更新。系统不会自动升级已安装插件。

### 启用时的启动门

启用会经过启动门，失败时拒绝启动，常见码：

| 码 | 含义 |
| --- | --- |
| `PLUGIN_SIGNATURE` | 签名校验失败 |
| `PLUGIN_INCOMPATIBLE` | 静态兼容性检查失败 |
| `PLUGIN_OFFICIAL_INDEX` | 声称官方但官方索引校验失败 |
| `PLUGIN_ISOLATED_UNAVAILABLE` | Isolated 运行时未通过 attestation |
| `PLUGIN_NATIVE_NOT_GRANTED` | 请求了 Native，但部署管理员尚未显式授予 |
| `PLUGIN_START_GATE` | 包未通过启动门的其它校验 |

若该插件摘要最近一次 schema 迁移记录为失败，启用也会被拒绝，直到同一摘要有一次成功迁移。

### 恢复

`POST /plugins/instances/{plugin_id}/recover` 仅部署管理员。恢复会沿用该实例已记录的运行时：若隔离后端是 Native，恢复仍按 Native 启动，不会悄悄改回 Isolated。

达到重启次数上限时返回 `PLUGIN_RESTART_CAP`（409）：不启动 worker，也不注册路由。期望状态若本来是启用，会保留这个意图；本来是停用则不会被恢复打开。

## Native 与 Isolated

默认运行时是 **Isolated**。

**Native** 必须由部署管理员对具体包摘要显式授予：

- `GET /plugins/native-grants`
- `POST /plugins/packages/{digest}/native-grant`
- `DELETE /plugins/packages/{digest}/native-grant`

官方身份不会自动升级为 Native。Native **不对恶意插件提供强制隔离**。账户管理员不能授予 Native。

组合建议：

- 社区或私有包：保持 Isolated。若 Isolated 运行时不可用，包只能入库，不能执行。
- 只有在部署管理员审阅过来源、权限与风险后，才对指定摘要授予 Native。
- 恢复失败实例时，先看该行的运行时标注，确认恢复不会改变隔离方式。

## 插件权限授权

「已安装插件」页下方有「插件权限授权」面板。

怎么用：

1. 在「插件」下拉框选择已安装插件。
2. 在「授予对象」中从已知团队成员或当前管理员中选择。
3. 面板列出「将授予」的声明权限，形如 `plugin.<plugin-id>.*`。若显示「该插件未声明权限」，则没有可授予项。
4. 点击「授予全部声明权限」。对应 `POST /plugins/permissions/grants`。
5. 「当前授权」列出已有记录，可逐条「撤销」。对应 `DELETE /plugins/permissions/grants`。

授权仅限本账户。它**不会**安装代码、授予 Native 或绑定 Provider。

缺少 `plugin.<plugin-id>.*` 授权时，插件插槽或功能页会提示无法加载：缺少授权，或当前账号无权打开该页。插件未启用或页面未注册时，提示也是插槽无法加载，但原因不同，应先到已安装页确认启停。

## Schema 迁移

插件可以自带 schema 迁移。它们**不会**在 API 启动时自动执行。

- 查看状态：`GET /plugins/schema-migrations`（部署管理员）。
- 执行：控制台「运行 schema 迁移」，或 `POST /plugins/instances/{plugin_id}/schema-migrations/run`。
- 请求体必须 `confirm: true`，否则 `PLUGIN_MIGRATION_CONFIRM_REQUIRED`。
- 成功时控制台显示「已应用：…」；没有新文件时显示「迁移已执行（没有新的迁移文件）」。
- 失败会记录失败状态，并阻止该摘要启动，直到后续成功应用。

组合：安装 →（如有迁移文件）手动运行 schema 迁移 → 再启用。不要假设启用会顺便迁移。

## Dynamic Values 与「动态配置」

Dynamic Values 是插件，插件 ID 为 `nexus.dynamic-values`。它不是核心授权表的一部分。未安装时，控制台「动态配置」显示「尚未安装 Dynamic Values」，并引导去市场。

控制台路径：`/plugins/dynamic-values`。插件扩展页若指向 Dynamic Values，会重定向到这个宿主页。

宿主页说明：管理数据集、版本发布与发行绑定。此页由宿主控制台提供，走现有插件管理路由与授权检查；只读 iframe 页不能写数据。

页面在以下情况不可用：

- 当前管理员不是部署管理员，无法列出已安装实例：提示仅部署管理员可管理已启用的插件功能页。
- 尚未安装该插件。
- 已安装但未启用：提示启用后才会出现可用的功能页面。

启用且可管理之后：

1. 选择产品。
2. **数据集**：填写数据集键（例如 `feature-flags`）和名称，创建。对应插件路由 `admin/datasets`。
3. **版本**：选择数据集，填写版本标签，以及一个值键和值内容，创建草稿版本。对应 `admin/versions`。草稿行可「发布」，对应 `admin/versions/publish`。
4. **发行绑定**：选择该产品下的发行，再选择已发布版本，「用于绑定」后保存。控制台保存的模式是 `pinned`。对应 `admin/release-bindings` 的 PUT；可删除绑定。

代理路径形如：

```http
GET /api/v1/plugins/instances/nexus.dynamic-values/routes/admin/datasets
```

组合：

| 组合 | 说明 |
| --- | --- |
| 市场 → 安装 → 启用 → 授权 → 动态配置 | 缺任一步，功能页都可能空白或提示未启用/缺授权 |
| 动态配置 + 产品 | 数据集按所选产品加载 |
| 动态配置 + 发行 | 绑定的是该产品下的发行，以及已发布的数据集版本 |
| 只读插件页 + 宿主页 | 只读 iframe 不能写；管理写入走宿主「动态配置」 |

## 插件数据：导出、保留与恢复

「已安装插件」页中，每行有「管理实例」按钮。打开后页面下方出现该实例的管理面板，其中「插件数据」区提供导出与恢复。这些操作仅部署管理员可用。

面板说明原文：导出不包含 Native 授权、Provider 绑定或能力提升；恢复会重新校验签名与隔离条件。

### 导出数据

1. 在「已安装插件」中点击目标插件的「管理实例」，打开管理面板。
2. 点击「导出数据」。对应 `POST /api/v1/plugins/instances/{plugin_id}/export`，带该实例的 `digest`。
3. 浏览器下载 `<plugin-id>-<digest 前 12 位>-plugin-data.json`。页面提示「已导出插件数据，内容摘要 …」。
4. 导出内容是一个 JSON 对象，包含格式标识、`plugin_id`、数据 schema、来源部署、插件的键值数据与文件。请按敏感数据保管。

### 恢复保留的数据

卸载插件时可以选择数据处理方式：

- 「保留插件数据（推荐），重新安装后可恢复。」这是默认方式。
- 「永久清除该插件的全部部署级数据，不可恢复。」选择后需要输入插件 ID 确认。

卸载并保留数据后，重新安装同一插件，再打开「管理实例」面板，点击「恢复保留数据」。对应 `POST /plugins/instances/{plugin_id}/restore`，不带导出内容时使用保留的数据。

### 从导出文件恢复

1. 先确保插件已重新安装。插件未处于已安装状态时，恢复会被拒绝，提示需要先重新安装。
2. 打开「管理实例」面板，在「从导出文件恢复」中选择 JSON 文件。
3. 文件不是有效 JSON 时，页面提示「恢复文件不是有效 JSON」；内容不是 JSON 对象时，提示「恢复文件必须是插件导出 JSON 对象」。
4. 成功后提示「插件数据已恢复」。

### 恢复会被拒绝的情况

| 情况 | 结果 |
| --- | --- |
| 插件未安装 | 拒绝，需先重新安装；恢复会重新检查签名与 Isolated 启动条件 |
| 导出文件的 `plugin_id` 与已安装插件不一致 | 拒绝 |
| 导出或保留数据来自其它部署 | 拒绝，`PLUGIN_RESTORE_SCOPE` |
| 导出的数据 schema 与当前包的 schema 不兼容 | 拒绝，保留现有数据不变 |
| 没有可恢复的保留数据 | `PLUGIN_DATA_NOT_RETAINED`；若数据已被永久清除则为 `PLUGIN_DATA_PURGED` |
| 请求既没有导出内容，也没有可用的保留数据 | `PLUGIN_RESTORE_BAD_EXPORT` |

组合：导出 + 重新安装 + 恢复，可用于升级前备份插件数据。恢复不会带回 Native 授权或 Provider 绑定，这些需要部署管理员另行处理。

## 账户级配置

「管理实例」面板中还有「账户级配置」：

1. 在「插件配置 JSON」中编辑一个 JSON 对象。
2. 点击「保存配置」。对应 `PUT /api/v1/plugins/instances/{plugin_id}/config`。
3. 内容不是有效 JSON 时提示「配置必须是有效的 JSON 对象」；是数组、字符串或 null 时提示「配置必须是 JSON 对象，不能是数组、字符串或 null」。

面板说明：Native、隔离、签名、网络、存储与能力字段由宿主拒绝，不能在配置中提权。尚未保存过配置时，面板提示当前没有已保存配置。

## GitHub Topic 发现

插件市场 `/plugins/marketplace` 的来源标签包含「GitHub」，并显示发现到的条目数。

1. 在「GitHub 关键词」输入框中填写附加关键词，点击「搜索」。留空则列出该 Topic 下的仓库。对应 `GET /api/v1/plugins/discover/github?q=…`，仅部署管理员。
2. 结果默认未审阅。发现结果不是安装许可：接口固定返回不可安装、不可执行、不能一键执行、不会自动更新。
3. 发现条目如果带有仓库链接，卡片提供跳转到 GitHub 的链接；没有入库的发现条目不能打开包详情进行批准安装。
4. GitHub 搜索失败或被限流时，页面提示「GitHub 发现暂不可用（已降级）。其余目录来源仍可浏览。」官方索引与已入库来源不受影响。

要把 GitHub 上的插件投入使用，需要先取得插件包文件，再通过市场的本地上传「入库（不执行）」，然后在详情页由部署管理员审阅并批准安装。

## Provider 绑定

Provider 接口仅部署管理员可用：`GET /api/v1/plugins/providers`、`POST /plugins/providers/bind`、`POST /plugins/providers/auto-prefer-official`、`GET /plugins/providers/resolve?slot=…`。绑定请求体包含 `slot`、`plugin_id`、`digest`，可选 `intent` 与 `official_identity`。

当前版本没有命名任何可绑定的 Provider 槽位（`NAMED_PROVIDER_SLOTS` 为空）。因此绑定请求会被拒绝并记录 `plugin.provider.bind.refused`，不会写入绑定。控制台目前也没有 Provider 绑定页面。因此当前版本没有可执行的 Provider 绑定步骤。

## 其它已落地的插件接口（管理向）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `POST` | `/plugins/packages/inspect` | 检查包，不安装 |
| `POST` `GET` | `/plugins/packages` | 入库 / 列表 |
| `GET` | `/plugins/instances/{plugin_id}/health` | 健康 |
| `POST` | `/plugins/instances/{plugin_id}/uninstall` | 卸载 |
| `POST` | `/plugins/instances/{plugin_id}/export`、`/restore` | 导出 / 恢复插件数据 |
| `GET` | `/plugins/updates` | 待手动处理的更新 |
| `GET` | `/plugins/providers`，`POST /plugins/providers/bind` | Provider；绑定仅部署管理员 |

这些接口的完整字段以运行中的 OpenAPI 为准。本文不描述未在控制台或路由中落地的市场计费、自动升级或第三方一键执行。

## 与授权主路径的关系

插件启停、Native 授予和权限授权都不改变许可证校验结果。客户端激活、在线校验、离线证仍走 [激活与占用](/integration/activate) 与 [校验与心跳](/integration/validate)。

Dynamic Values 管理的是插件自己的数据集与发行绑定，不能代替许可证、策略或设备绑定。
