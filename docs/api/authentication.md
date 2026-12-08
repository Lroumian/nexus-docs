# 认证

API 同时接受管理面凭证与产品面客户端凭证。产品 SDK **不得**把账户管理员凭据打进终端用户应用。

## 管理员登录

<EndpointSample
  method="POST"
  path="/api/v1/auth/login"
  status="200"
  auth="无需 Bearer"
  request='{"email":"admin@example.com","password":"your-password","account_slug":"optional-account","otp":"123456"}'
  response='{"access_token":"<jwt>","token_type":"bearer"}'
  note="account_slug 与 otp 可选。otp 若提供，长度须为 6–8。"
/>

之后在请求头携带：

```http
Authorization: Bearer <access_token>
```

管理员 JWT 使用 HS256，有效期由 `JWT_EXPIRE_MINUTES` 控制，默认为 720 分钟。登录失败返回 `LRM_AUTH_INVALID`（401）。缺失、过期或已吊销的 Bearer 返回 `LRM_AUTH_UNAUTHORIZED`（401）。

管理员也可签发和管理 API Token（`/api/v1/tokens` 以及产品、用户、环境下的 tokens 子资源）。新令牌的明文只在创建或轮换时返回一次。

## 客户端令牌（License Token / Machine Token）

| 凭证 | 前缀 | 用途 |
| --- | --- | --- |
| License Token | `lrm_lt_` | 产品面引导：激活、获取租约、签发离线证、读取证摘要与公钥 |
| Machine Token | `lrm_mt_` | 激活或取租成功后：解绑、心跳、释放、克隆信号、离线证 |
| 管理员 JWT | JWT | 仅管理面、联调或你自己的服务端代理 |

使用方式：

```http
Authorization: Bearer lrm_lt_…
Authorization: Bearer lrm_mt_…
```

作用域约束已经落地：License Token 不能用于解绑、心跳或释放，否则返回 `403` 与 `LRM_AUTH_SCOPE_DENIED`。Machine Token 绑定到具体机器与许可证。管理员接口（签发/吊销、铸造客户端令牌、清除隔离、续期、轮换签名密钥等）仍只接受管理员凭证。

典型引导顺序：

1. 管理员调用 `POST /api/v1/licenses/{license_id}/client-tokens` 铸造 License Token，明文只出现一次。
2. 客户端用 License Token 激活或获取租约。
3. 成功响应中的 `machine_token` 明文只出现一次；随后改用 Machine Token。
4. 幂等重放不会再次返回明文 Machine Token。

策略默认 `authentication_strategy=TOKEN` 时，产品写路径应走上述 LT/MT。

## 许可证密钥认证

除 LT/MT 外，实现还支持用**许可证密钥**作为产品面凭证，但受策略开关约束：

| `authentication_strategy` | 许可证密钥头 | Bearer LT/MT |
| --- | --- | --- |
| `TOKEN`（默认） | 否 | 是 |
| `LICENSE` | 是 | 否（令牌认证会被策略拒绝） |
| `MIXED` | 是 | 是 |
| `SESSION` | 否（走会话） | 视实现与策略 |
| `NONE` | 否 | 否 |

密钥头格式：

```http
Authorization: License <完整许可证密钥>
```

部分路径也接受 HTTP Basic，并把 **password** 当作许可证密钥（用户名可忽略）；显式的 `Authorization: License` / Bearer 优先。策略未允许密钥认证时返回 401，文案为 license key authentication is disabled by policy。

**按密钥做只读校验**不必走上述头，应调用：

```http
POST /api/v1/licenses/validate-by-key
```

把 `license_key` 放在 HTTPS JSON 体中。该接口不要求 Bearer。切勿把完整密钥写入日志、URL 查询串或工单。

吊销/废弃的许可证在密钥认证层可直接 401（`LRM_LIC_REVOKED`）；在线校验决策路径则在 HTTP 200 的 `deny_code` 中返回吊销等原因。账户级“拒绝过期密钥认证”开关（`auth_reject_expired_license_key`）开启时，过期证的密钥认证也会在认证层失败。

## 许可证权限字符串

许可证（及由其派生的客户端凭证）携带权限列表，例如 `license.validate`、`machine.create`。缺权限时按路由映射返回鉴权失败。创建许可证时可显式设置 `permissions`；否则使用账户 `default_license_permissions` 或平台默认集。详见 [功能详解](/guide/features#_5-许可证-license-与密钥)。

## 环境头

管理面请求可以使用：

```http
X-LRM-Environment: <environment-key-or-id>
```

用于把列表与写入限制在指定环境。客户端令牌的环境范围由令牌自身决定，不靠此头覆盖跨范围访问。使用许可证密钥认证时，服务端会结合许可证所属环境检查请求环境上下文。

## 安全注意

- 校验 TLS 证书与主机名；不要在携带密钥的请求上忽略证书校验或跟随到明文 HTTP。
- 管理员 JWT、license key、LT/MT 都是密钥材料；轮换与泄露响应流程应事先准备。
- 入站限流触发 429 + `Retry-After`。生产在 Redis 不可用时对受保护请求失败关闭，不会无限放行。
