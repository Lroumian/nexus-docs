# 资源模型

所有业务对象都属于一个租户账户。下面只描述已经出现在路由与 schema 中的核心资源，不是完整的数据库说明书。

## 账户与身份

- **Account**：多租户边界。
- **Customer**：账户下的被授权方，可被禁止或解禁。
- **User / Team**：管理面用户与团队成员。
- **Environment**：可选的环境作用域，请求可通过 `X-LRM-Environment` 指定。

## 授权对象

- **Product**：可授权软件的标识。其下列出策略、许可证、机器与用户。
- **Policy**：规则模板，包含模式（`NODE_LOCKED` / `FLOATING`）、席位或并发上限、期限与可选签到间隔等。发布后供签发使用；已签发许可证读取的是冻结快照，而不是策略的热更新值。
- **Entitlement**：可复用的能力码，可启用或退役，并可挂到策略或许可证上。
- **License**：授权实例。草稿创建后需签发。响应中的管理视图包含 `policy_snapshot`、状态、期限与配额覆盖等；客户端安全视图不返回许可证密钥材料。

许可证常见关系路径：

- `/licenses/{id}/product`、`/policy`、`/owner`、`/group`、`/environment`
- `/licenses/{id}/machines`、`/leases`、`/entitlements`、`/users`、`/processes`
- `/licenses/{id}/client-tokens`（别名 `/tokens` 用于部分令牌读写）

## 运行时对象

- **Machine**：由指纹识别。账户内同一指纹复用同一台机器记录。
- **Binding**：节点锁定下许可证与机器的占用关系，状态包括 `ACTIVE` 与 `RELEASED`。
- **Lease**：浮动模式下的有时限占用。常见状态包括 `OPEN`、`GRACE`、`CLOSED`。心跳依靠单调递增的 `seq`。
- **Process**：挂在机器上的进程占用，同样用心跳维持。

## 密钥、令牌与事件

- **Signing key**：用于离线证等签名。列表与轮换不返回私钥；公钥走 `/signing-keys/current/public` 与 `/signing-keys/{kid}/public`。
- **Client token / API token**：见 [认证](/api/authentication)。
- **Revocation**：吊销记录，可供离线校验同步。
- **Webhook**：出站事件订阅、投递与重试。接收方可读取 webhook 用途的公钥。

## 元数据

多数可写资源支持 `metadata` 对象：键必须是字符串，最多 64 个键、深度不超过 4、序列化后不超过 16 KiB。非法形状会在请求校验阶段被拒绝。
