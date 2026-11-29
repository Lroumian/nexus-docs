# 认证

API 同时接受管理面凭证与产品面客户端令牌。产品 SDK 不得把账户管理员凭据打进终端用户应用。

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

## 客户端令牌

| 凭证 | 前缀 | 用途 |
| --- | --- | --- |
| License Token | `lrm_lt_` | 产品面引导：激活、获取租约、签发离线证、读取证摘要与公钥 |
| Machine Token | `lrm_mt_` | 激活或取租成功后：解绑、心跳、释放、克隆信号、离线证 |
| 管理员 JWT | JWT | 仅管理面、联调或你自己的服务端代理 |

使用方式同样是 `Authorization: Bearer <token>`。

作用域约束已经落地：License Token 不能用于解绑、心跳或释放，否则返回 `403` 与 `LRM_AUTH_SCOPE_DENIED`。Machine Token 绑定到具体机器与许可证。管理员接口（签发/吊销、铸造客户端令牌、清除隔离、续期、轮换签名密钥等）仍只接受管理员凭证。

典型引导顺序：

1. 管理员调用 `POST /api/v1/licenses/{license_id}/client-tokens` 铸造 License Token，明文只出现一次。
2. 客户端用 License Token 激活或获取租约。
3. 成功响应中的 `machine_token` 明文只出现一次；随后改用 Machine Token。
4. 幂等重放不会再次返回明文 Machine Token。

当前不能把许可证密钥字符串直接当作 `Authorization` 使用。按密钥校验应走 `POST /api/v1/licenses/validate-by-key`，把 `license_key` 放在 HTTPS 请求体中。

## 环境头

管理面请求可以使用：

```http
X-LRM-Environment: <environment-key-or-id>
```

用于把列表与写入限制在指定环境。客户端令牌的环境范围由令牌自身决定，不靠此头覆盖跨范围访问。
