# 离线检验

离线证由服务端签发，由客户端在本地验签。不存在「代客户端验签」的 HTTP 接口。

## 签发

```http
POST /api/v1/licenses/{license_id}/offline-certificates
Authorization: Bearer <LT、MT 或管理员凭证>
```

```json
{
  "ttl_seconds": 3600,
  "idempotency_key": "optional-client-key",
  "allow_override": false
}
```

`ttl_seconds` 可选，必须大于 0 且不超过 7 天。产品面必须保持 `allow_override=false`，让服务端按许可证与策略快照填充权益和机器约束。同一 `idempotency_key` 重放时，`idempotent_replay` 为 `true`。

`certificate` 对象在成功路径上包含：

| 字段 | 含义 |
| --- | --- |
| `alg` | 签名算法，当前为 Ed25519 |
| `kid` | 签名密钥 id |
| `iss` | 签发方账户 id |
| `sub` | 许可证 id |
| `iat` / `exp` | 生效与过期，Unix 秒；`exp - iat` 不超过 7 天 |
| `entitlements` | 权利快照 |
| `machine_constraints` | 机器约束快照 |
| `sig` | 对不含 `sig` 的载荷做规范 JSON 后的 Ed25519 签名 |

如果出现私钥材料字段，客户端必须丢弃该载荷。

## 公钥

按证书中的 `kid` 选择公钥：

- `GET /api/v1/signing-keys/current/public` 返回 `{ kid, alg, public_key_b64, is_current }`
- `GET /api/v1/signing-keys/{kid}/public` 按 kid 读取

这两个接口接受管理员 JWT 或 LT/MT。`GET /signing-keys` 与 `GET /signing-keys/current` 只返回元数据，不含公钥。轮换后应保留旧 kid 的公钥，直到对应证书自然过期。

## 验签顺序

1. 断言必填字段；缺少 `sig` 视为 `LRM_CERT_VERIFY_FAILED`。
2. 按 `kid` 查找本地公钥；没有匹配则为 `LRM_CERT_WRONG_KEY`。
3. 规范序列化去掉 `sig` 后的对象并做 Ed25519 验签。对象键按字典序排序，JSON 使用 UTF-8、紧凑分隔符、`sort_keys=true`、`ensure_ascii=false`；数组元素顺序保持不变。失败为 `LRM_CERT_VERIFY_FAILED`。
4. 用 Unix 秒比较时间：过早为 `LRM_CLK_SKEW`，过晚为 `LRM_CERT_EXPIRED`。默认允许 60 秒偏差。
5. 更新单调时钟锚。若当前时间明显早于已记录的时间，返回 `LRM_CERT_CLOCK_ROLLBACK`。
6. 如启用吊销检查，在这一步查询吊销列表，命中则为 `LRM_CERT_REVOKED`。
7. 再按权益与机器约束做产品决策。

有效期超过一小时的证书，要求调用方提供安全、可持久的单调锚；进程内内存表只适合测试，否则应返回 `LRM_CERT_SECURE_STORE_REQUIRED`。

## 吊销列表

`GET /api/v1/revocations` 与 `GET /api/v1/revocations/status` 接受 LT、MT 或管理员凭证。`crl_mode=online` 时，校验前必须成功拉取并应用列表，失败为 `LRM_CRL_FETCH_FAILED`。`crl_mode=offline` 只使用本地缓存和证书本身的有效期，没有缓存时不能永久放行。服务端若标记截断（`truncated=true`），客户端应替换而非合并本地缓存。

## 进阶与组合

| 组合 | 说明 |
| --- | --- |
| 离线证 + 在线校验 | 联网后应再次 `validate`；不要无限延长离线窗来规避吊销。 |
| 离线证 + CRL | `crl_mode=online` 必须成功拉取；`offline` 仅用缓存，无缓存不可永久放行。 |
| 离线证 + 策略 TTL | 请求 `ttl_seconds` 不能超过策略/实现上限（7 天）与试用剩余时间。 |
| 离线证 + `allow_override` | 产品面必须为 `false`；管理员覆盖会审计且权限不足会 403。 |
| `ED25519_SIGN` 策略 scheme | 描述签名材料类别；**不会**给在线 JSON 校验响应自动附带可验签字段。 |
| 长 TTL + 安全锚 | 超过一小时的证要求安全单调锚，否则本地 `LRM_CERT_SECURE_STORE_REQUIRED`。 |

