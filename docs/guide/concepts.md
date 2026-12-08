# 核心概念

Nexus 用一组稳定的领域对象描述软件授权。下面的定义来自官方术语表与已落地的状态机，是阅读 API 和对接指南的共同词汇。更细的操作说明与组合见 [功能详解与组合用法](/guide/features)。

## 对象关系

租户账户（Account）是多租户边界，持有产品、策略与签发密钥。账户下有客户（Customer）与可选环境（Environment）。你为软件定义**产品**，用**策略**约束访问规则，再向客户签发**许可证**。许可证上可以附带**权益**，并携带客户端**权限**字符串。客户端用设备指纹激活**机器**，在节点锁定模式下占用**席位（绑定）**，在浮动模式下持有带心跳的**租约**。

<ConceptExplorer />

## 术语

| 中文 | 英文 | 含义 |
| --- | --- | --- |
| 租户账户 | Account | 平台侧多租户边界；持有产品、策略与签发密钥。 |
| 环境 | Environment | 账户内命名空间；请求可用 `X-LRM-Environment` 限定。 |
| 客户 | Customer | 账户下的被授权方（企业或个人）。 |
| 产品 | Product | 可授权的软件或模块集合标识。 |
| 策略 | Policy | 控制席位上限、期限、节点锁定或浮动、宽限、计量等规则模板。 |
| 许可证 | License | 对某客户与产品在策略约束下的授权实例。签发后会冻结一份 `policy_snapshot`。 |
| 许可证密钥 | License key | 签发生成的持有证明字符串；短前缀不是密钥。 |
| 权益 | Entitlement | 许可证上可消费的能力码，例如功能开关或配额键。 |
| 机器 / 设备 | Machine / Device | 客户端运行环境的逻辑身份，由指纹派生。 |
| 指纹 | Fingerprint | 稳定硬件或环境属性的规范化标识，用于绑定；协议要求 1–255 字符。采集算法由客户端完成。 |
| 绑定 | Binding | 许可证与机器的关联记录（激活态）。 |
| 席位 | Seat | 节点锁定场景下「占用一个设备位」的配额单位。 |
| 租约 | Lease | 浮动或并发场景下有时效的占用凭证，靠心跳续期。 |
| 用量 | Usage | 可计量资源在累计或窗口内的消费。 |
| 离线证 | Certificate | 可在本地校验的签名授权载荷，包含有效期与权利快照。 |
| 宽限期 | Grace Period | 过期或心跳失败后仍允许受限使用的时间窗。 |
| 吊销 / 废弃 | Revoke / Retire | 吊销使许可证立即失效；废弃是终态归档，不可再激活或续期。 |
| 在线校验 | Validate / Decision | 只读权威决策：`allow` / `deny` / `grace` / `expired`。 |

## 策略模式

策略通过 `policy_snapshot.mode` 决定客户端主路径。交叉调用会返回 `LRM_LEASE_MODE_DENIED`（HTTP 409）。

| 模式 | 占用模型 | 客户端主路径 |
| --- | --- | --- |
| `NODE_LOCKED` | 绑定 + 席位 | 激活 → 可选签发离线证 → 解绑 / 换机 |
| `FLOATING` | 租约 + 心跳 | 获取租约 → 心跳续期 → 释放 |

SDK 应在激活或取租前读取 `GET /api/v1/licenses/{id}`，按快照中的模式选择 API。

其它策略维度（严格模式、指纹/产品 scope、认证策略、签到、心跳、过期策略）见 [功能详解 · 策略](/guide/features#_3-策略-policy)。

## 许可证状态

<LicenseStates />

| 状态 | 说明 |
| --- | --- |
| `DRAFT` | 草稿，尚未签发；其上不应存在有效绑定、租约或离线证。 |
| `TRIAL` | 试用中。 |
| `ACTIVE` | 已签发且在有效期内。 |
| `GRACE` | 进入宽限期。 |
| `SUSPENDED` | 已暂停；可恢复。 |
| `EXPIRED` | 已过期。 |
| `REVOKED` | 已吊销，不能再回到可用状态。 |
| `RETIRED` | 终态归档。 |

创建草稿后，`Issue` 进入 `TRIAL` 或 `ACTIVE`。`ACTIVE` / `TRIAL` 可进入宽限、过期、暂停或吊销；暂停后可恢复；过期后可由管理面续期回到 `ACTIVE`，或废弃为 `RETIRED`。吊销与废弃不可再变为 `ACTIVE`、`TRIAL` 或 `GRACE`。

管理面续期必须把新的 `expires_at` 设为严格大于 `max(当前 expires_at, 当前时间)`。回拨或未延后返回 `LRM_LIC_RENEW_NOT_MONOTONIC`；已延后但仍不晚于现在则返回 `LRM_LIC_RENEW_NOT_FUTURE`。

## 设备状态

| 状态 | 说明 |
| --- | --- |
| `REGISTERED` | 指纹已登记，尚未占用席位或租约。 |
| `BOUND` | 节点锁定下持有有效绑定。 |
| `LEASED` | 浮动模式下持有未过期租约。 |
| `HEARTBEAT_GRACE` | 心跳超时后进入租约宽限。 |
| `RELEASED` | 已主动解绑或归还租约。 |
| `QUARANTINED` | 因风控隔离，拒绝新的占用。 |
| `DECOMMISSIONED` | 退役终态。 |

## 凭证与权限（摘要）

| 凭证 | 用途 |
| --- | --- |
| 管理员 JWT / API Token | 管理面 |
| License Token `lrm_lt_` | 产品引导 |
| Machine Token `lrm_mt_` | 解绑、心跳、释放等 |
| 许可证密钥 + `Authorization: License` | 仅当策略 `LICENSE` / `MIXED` |
| `validate-by-key` 请求体中的密钥 | 只读校验，不走 Authorization |

完整规则见 [认证](/api/authentication)。

## 下一步

- 功能级说明与组合：[功能详解](/guide/features)
- 可操作步骤：[快速开始](/guide/quickstart) 与 [典型流程](/guide/flows)
- 接口形态：[资源模型](/api/resources)
