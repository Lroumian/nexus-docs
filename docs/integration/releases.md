# 发行与升级

Nexus 支持按产品管理发行（Release）与制品（Artifact），并提供升级检查接口。授权校验与升级检查是**两条独立路径**：可以先完成激活/校验联调，再配置发行包。

完整上传、渠道、约束与下载票据细节以运行中的 OpenAPI 与控制台为准。下文只覆盖已落地、对接方最常用的升级检查契约。

## 升级检查

```http
GET /api/v1/releases/actions/upgrade?product=<产品ID或引用>&platform=<平台>&filetype=<扩展名>&version=<当前版本>&channel=stable
```

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `product` | 是 | 产品 UUID 或产品引用 |
| `platform` | 是 | 制品平台（与已上传制品匹配） |
| `filetype` | 是 | 文件类型/扩展名（服务端会规范化，可带或不带点） |
| `version` | 是 | 客户端当前 semver；无法解析时 400 `LRM_UPGRADE_VERSION_INVALID` |
| `channel` | 否 | 默认 `stable` |
| `constraint` | 否 | 悲观版本约束，例如 `1`、`1.2`、`1.2.3`。候选版本须与之同一主版本；只给主版本时该主版本内均可，给到次版本时次版本不低于约束，给全三段时次版本相同且修订号不低于约束。非法时 400 `LRM_UPGRADE_CONSTRAINT_INVALID` |

认证：

- 接口声明允许匿名探测；若产品 `distribution_strategy` 不是 `OPEN`，匿名调用直接 **204**（无升级），避免泄露非公开发行。
- 持有适用凭证（如含 `release.upgrade` / `release.download` 权限的客户端令牌或管理员）时，在可见的已发布制品中挑选更高版本。

结果：

| HTTP | 含义 |
| --- | --- |
| **204** | 无满足条件的升级（含无权下载时的静默 204） |
| **303** | 有升级；`Location` 指向制品下载；正文 JSON 含 `current`、`next`、`artifact` |
| **400** | 产品/版本/约束非法 |
| **422** | 例如同版本多制品歧义 `LRM_ARTIFACT_AMBIGUOUS` |

也可按发行引用调用 `GET /releases/{release_ref}/actions/upgrade`（额外平台/类型过滤语义见 OpenAPI）。

## 怎么用

1. 管理面为产品创建 Release，上传 Artifact，将状态推进到可分发（已发布 / 已上传）。
2. 客户端启动或用户点击检查更新时调用升级接口，带上当前版本与平台。
3. 收到 303 后再按 `Location` 与账户的分发策略下载；不要把 204 当成错误。
4. 遵守入站限流；429 时看 `Retry-After`。

## 进阶

- **渠道**：用 `channel` 限制候选发行。`stable` 只看 stable；`rc`、`beta`、`alpha` 依次包含更稳定的渠道；`dev` 只看 dev。
- **约束**：用 `constraint` 限制可升级到的版本范围，始终限定在同一主版本内（非法约束会被拒绝，而不是静默忽略）。规则见 [功能详解 · 发行与升级检查](/guide/features#_12-发行与升级检查)。
- **权限**：即使找到更高版本，缺少 `release.download` 时根升级接口会返回 204，而不是 403——客户端应把它当成“当前不可升级”，并在管理面核对权限与分发策略。
- **OPEN 产品**：才适合匿名升级探测；`LICENSED` / `CLOSED` 需持证或管理凭证。

## 组合

| 组合 | 说明 |
| --- | --- |
| 升级 + 许可证权限 | 产品客户端令牌需包含 `release.upgrade`（及实际下载所需的 `release.download`）。 |
| 升级 + 环境 | 发行可归属环境；可见性仍受凭证与分发策略约束。 |
| 升级 + 在线校验 | 校验 `version` / `checksum` scope 与升级检查不同：前者是授权决策输入，后者是找新包。 |
| 旧更新 API | 第三方历史路径（例如旧面板的版本检查）与本接口不兼容，应分别适配，确认前不要删除旧路径。 |

## 边界

- 未配置已发布制品时，升级检查会稳定返回 204；这不代表授权系统故障。
- 本文不展开制品存储后端、下载票据 HMAC 轮换等运维细节；见 [环境变量](/config/environment) 中的 `ARTIFACT_*` 与下载票据相关键。
