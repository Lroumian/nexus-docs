# 错误码

HTTP 业务错误的响应体统一为：

```json
{ "detail": { "code": "LRM_SEAT_EXHAUSTED", "message": "…" } }
```

在线校验的业务拒绝仍然是 HTTP 200，把原因放在 `deny_code`。离线验签失败码由客户端本地产生，通常不经过 HTTP。精确常量以服务端源码为准。

## 认证与定位

| 码 | HTTP | 含义 | 建议 |
| --- | --- | --- | --- |
| `LRM_AUTH_UNAUTHORIZED` | 401 | 缺少 Bearer，或 JWT / 客户端令牌无效、过期、已吊销 | 刷新凭证；产品路径使用 LT/MT |
| `LRM_AUTH_INVALID` | 401 | 登录邮箱或密码错误 | 仅用于登录，不要在激活环路重试 |
| `LRM_AUTH_FORBIDDEN` | 403 | 权限不足，例如非账户管理员使用 `allow_override` | 去掉 override |
| `LRM_AUTH_SCOPE_DENIED` | 403 | 凭证类型越权，例如用 License Token 解绑或心跳 | 改用 Machine Token 或管理员凭证 |
| `LRM_LIC_NOT_FOUND` | 404 | 许可证不存在或不在本租户 | 检查 ID 与租户 |
| `LRM_LIC_STATE_INVALID` | 409 | 当前状态不允许该操作，例如对终态轮换密钥 | 先签发或改用可用许可证 |
| `LRM_MACH_NOT_FOUND` | 404 | 机器不存在 | 重新激活或取租 |
| `LRM_KEY_NOT_FOUND` | 404 | 签名公钥 kid 不存在 | 改拉当前公钥 |
| `LRM_TOKEN_NOT_FOUND` | 404 | 客户端令牌不存在或不属于该许可证 | 核对 token 与许可证 |
| `LRM_BIND_NOT_FOUND` | 404 | 没有有效绑定 | 可视为已解绑 |

## 席位、换机与租约

| 码 | HTTP | 含义 | 建议 |
| --- | --- | --- | --- |
| `LRM_SEAT_EXHAUSTED` | 409 | 席位已满，不会隐式顶替 | 走 `migrate-machine`，不要 unbind + activate |
| `LRM_SEAT_CONFLICT` | 409 | 并发绑定冲突 | 短暂退避后重试一次 |
| `LRM_SEAT_STATE_DENIED` | 409 | 许可证状态不允许占座 | 停止使用并检查许可证状态 |
| `LRM_LEASE_MODE_DENIED` | 409 | 模式与 API 不匹配 | 按 `policy_snapshot.mode` 切换接口 |
| `LRM_ACT_TRANSFER_LIMIT` | 409 | 换机次数耗尽或策略不允许替换 | 停止换机，不要改走解绑再激活 |
| `LRM_ACT_NOT_BOUND` | 409 | 源机器当前没有有效绑定 | 核对 `from_machine_id` |
| `LRM_IDEM_IN_FLIGHT` | 409 | 同一幂等键正在处理 | 稍后用同一键重试 |
| `LRM_IDEM_PAYLOAD_MISMATCH` | 409 | 同一幂等键但请求体不同 | 换新键或对齐首次请求体 |
| `LRM_LEASE_POOL_FULL` | 409 | 并发池已满 | 有限次退避后重试 |
| `LRM_LEASE_NOT_FOUND` | 404 | 租约不存在 | 重新获取 |
| `LRM_LEASE_EXPIRED` | 409 | 租约已过期或已关闭，但许可证本身可能仍有效 | 重新获取；若证已到期，服务端会优先给出 `LRM_LIC_EXPIRED` |
| `LRM_LEASE_GRACE_EXPIRED` | 409 | 租约宽限已尽 | 重新获取 |
| `LRM_LEASE_SEQ_STALE` | 409 | 心跳 `seq` 不大于服务端值 | 不要刷新本地 TTL；对齐后再用 `server_seq + 1` |
| `LRM_LEASE_OWNER_MISMATCH` | 409 | 心跳指纹与租约机器不符 | 停止并检查设备身份 |

## 隔离、心跳与证书

| 码 | HTTP | 含义 | 建议 |
| --- | --- | --- | --- |
| `LRM_ACT_QUARANTINED` | 409 | 机器已隔离 | 阻断功能，由管理员解除隔离 |
| `LRM_ACT_STILL_QUARANTINED` | 409 | 尚不满足解除条件 | 不要循环调用清除接口 |
| `LRM_ACT_DECOMMISSIONED` | 409 | 机器已退役 | 更换指纹或机器身份 |
| `LRM_CERT_OVERRIDE_DENIED` | 403 | 覆盖签发被拒绝 | 以 `allow_override=false` 重试 |
| `LRM_CERT_STATE_DENIED` | 409 | 当前许可证状态不可签发离线证 | 检查许可证状态 |
| `LRM_CERT_TTL_EXCEEDED` | 409 | TTL 超过 7 天，或试用剩余时间不足 | 减小 `ttl_seconds` |

本地验签常见码（不经 HTTP）：`LRM_CERT_MISSING_FIELD`、`LRM_CERT_VERIFY_FAILED`、`LRM_CERT_WRONG_KEY`、`LRM_CERT_EXPIRED`、`LRM_CLK_SKEW`（时钟过慢或尚未生效）、`LRM_CERT_CLOCK_ROLLBACK`、`LRM_CERT_SECURE_STORE_REQUIRED`。若载荷中出现私钥相关泄漏指示 `LRM_CERT_PRIVATE_KEY_LEAK`，应立即丢弃。

吊销同步相关：`LRM_CERT_REVOKED`、`LRM_CRL_FETCH_FAILED`、`LRM_CRL_SCOPE_DENIED`、`LRM_CRL_SINCE_INVALID`。

## 许可证生命周期

| 码 | HTTP | 含义 | 建议 |
| --- | --- | --- | --- |
| `LRM_LIC_REVOKED` / `LRM_LIC_RETIRED` | 视调用 | 已吊销或废弃 | 立即停止功能 |
| `LRM_LIC_INVALID_TRANSITION` | 409 | 状态迁移不被允许 | 回到管理面检查 |
| `LRM_LIC_EXPIRED` | 409 | 已过权威截止且宽限已尽 | 由管理员续期；不要靠心跳保活 |
| `LRM_LIC_NOT_STARTED` | 409 | `starts_at` 仍在未来 | 等待生效 |
| `LRM_LIC_CHECKIN_REQUIRED` | 409；在校验中为 `deny_code`（HTTP 200） | 已到签到截止 | 调用 `POST …/check-in` 后再重试 |
| `LRM_LIC_RENEW_DUP` | 409 | 同一 `period_id` 已使用且请求体不一致 | 换新周期或对齐首次请求 |
| `LRM_LIC_RENEW_NOT_MONOTONIC` | 409 | 新截止未严格晚于当前截止 | 提高 `expires_at` |
| `LRM_LIC_RENEW_NOT_FUTURE` | 409 | 新截止晚于当前值，但并不晚于现在 | 续到严格的未来时刻 |
| `LRM_LIC_RENEW_DENIED` | 409 | 当前状态或快照不允许续期 | 试用请先转正，不要对暂停态直接续期 |

## 校验拒绝码

以下码出现在校验响应的 `deny_code`，不是 HTTP 错误。

| 码 | 含义 |
| --- | --- |
| `LRM_SCOPE_ENVIRONMENT_MISMATCH` / `_REQUIRED` | 环境不符或策略要求提供环境 |
| `LRM_SCOPE_PRODUCT_MISMATCH` / `_REQUIRED` | 产品不符或缺失 |
| `LRM_SCOPE_POLICY_MISMATCH` / `_REQUIRED` | 策略不符或缺失 |
| `LRM_SCOPE_USER_MISMATCH` / `_REQUIRED` | 客户 ID 或邮箱不符或缺失 |
| `LRM_SCOPE_MACHINE_MISMATCH` / `_REQUIRED` | 机器未关联、不符或缺失 |
| `LRM_SCOPE_FINGERPRINT_EMPTY` / `_MISMATCH` / `_REQUIRED` | 指纹 scope 不满足策略 |
| `LRM_SCOPE_COMPONENT_EMPTY` / `_MISMATCH` / `_REQUIRED` | 组件 scope 不满足策略 |
| `LRM_SCOPE_CHECKSUM_MISMATCH` / `_REQUIRED` | 校验与已发布制品不符或缺失 |
| `LRM_SCOPE_VERSION_MISMATCH` / `_REQUIRED` | 版本没有对应的已发布制品，或缺失 |
| `LRM_SCOPE_ENTITLEMENT_EMPTY` | 显式传入了空的权益列表 |
| `LRM_ACT_HEARTBEAT_NOT_STARTED` | 策略要求心跳，但机器尚未开始且仍在创建窗口内 |
| `LRM_ACT_HEARTBEAT_DEAD` | 心跳已超时 |

入站限流触发时返回 429，并带 `Retry-After`。Redis 不可用时，生产环境对受保护请求失败关闭（503），不会退化为无限放行。
