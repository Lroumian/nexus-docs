# 校验与心跳

## 在线校验

按许可证 ID：

```http
POST /api/v1/licenses/{license_id}/validate
Authorization: Bearer <LT、MT 或管理员凭证>
```

```json
{
  "fingerprint": "device-stable-id",
  "product": "11111111-1111-1111-1111-111111111111",
  "entitlements": ["feature.a"]
}
```

按许可证密钥时调用 `POST /api/v1/licenses/validate-by-key`，把 `license_key` 放在请求体中；密钥不得放入 URL。该接口可以不带 Bearer。别名路径（如 `/validate-key`）存在但不作为文档主入口。

### 请求字段（已落地）

| 字段 | 说明 |
| --- | --- |
| `fingerprint` | 单指纹，1–255 字符 |
| `fingerprints` | 多指纹列表（最多 100），配合匹配策略 |
| `machine_id` / `machine` | 机器 UUID |
| `product` / `policy` / `environment` / `user` | scope 输入 |
| `components` | 组件 scope（常需同时提供 `fingerprint`） |
| `checksum` / `version` | 制品校验和与版本 scope |
| `entitlements` | 最多 50 个，区分大小写 |
| `jti` | 可选；命中吊销条目可为 `LRM_CERT_REVOKED` |
| `usage` | 可选用量上下文 |

`ValidateByKeyRequest` 在上述字段之外**必填** `license_key`。

### 响应字段（`ValidateResponse`）

| 字段 | 说明 |
| --- | --- |
| `decision` | `allow` / `deny` / `grace` / `expired` |
| `allowed` | `decision != "deny"`。当前到期后的在线校验是 `deny`，不会因为策略保存了 `MAINTAIN_ACCESS` / `ALLOW_ACCESS` 而放行 |
| `deny_code` | 拒绝原因；允许时为 `null` |
| `phase` | 期限相位（与服务端 period 求值一致） |
| `expired_access` | `decision == "expired"` 时为 true |
| `state` | 许可证状态 |
| `evaluated_at` | 服务端 UTC 评估时间 |
| `authority_ends_at` / `effective_grace_ends_at` | 权威截止与宽限截止 |
| `checkin_required` 等 | 签到相关 |
| `lookup` | `license_id` 或 `license_key` |
| `license` | id、state、mode、期限、最近校验版本/校验和等 |
| `occupancy` | `checked` / `status`（`unchecked`\|`held`\|`missing`）/ 席位与租约水位等 |
| `entitlements` | `requested` / `granted` / `missing` |
| `usage` / `overage` | 用量与软超额信号（拒绝决策上不回显软超额） |

HTTP 始终为 200（业务路径）。根据 `decision` 分支：

- `allow` / `grace`：业务可用或处于宽限（仍建议展示宽限提示）。
- `deny`：查看 `deny_code`，禁止当成网络抖动。
- `expired`：响应枚举里保留了这个取值，`allowed` 在该取值下为 true。但当前实现把 `ALLOW_ACCESS` / `MAINTAIN_ACCESS` 折成 `REVOKE_ACCESS`，到期且宽限已尽的在线校验实际返回 `decision=deny`、`deny_code=LRM_LIC_EXPIRED`。客户端不要依赖 `decision=expired` 做放行。
- 认证、参数或传输错误才走 HTTP 4xx/5xx。

通过校验不等于已经绑定、持有租约、完成续期或持有离线证。客户端不要在本地重算期限或权利。

策略若要求心跳但机器尚未开始，`deny_code` 可能为 `LRM_ACT_HEARTBEAT_NOT_STARTED`，应先调用 `POST /api/v1/machines/{machine_id}/ping-heartbeat`。若心跳已超时，则为 `LRM_ACT_HEARTBEAT_DEAD`。

另有 `GET /licenses/{id}/validate` 快速校验路径：仍走决策引擎，但对部分 scope 有简化（实现上对严格占用门等行为以源码为准）；产品集成请优先使用 POST。

## 未绑定 vs 指纹不匹配 vs 产品不匹配

在启用指纹 scope / 设备级校验的典型配置下：

| 情况 | 常见 `deny_code` | 客户端动作 |
| --- | --- | --- |
| 证有效但本指纹无占用 | `LRM_ACT_NOT_BOUND` | 仅此码可尝试激活 |
| 其它设备已占用席位 | `LRM_SCOPE_FINGERPRINT_MISMATCH` | 提示联系管理员换机；不要当未绑定 |
| 请求产品 ID 不符 | `LRM_SCOPE_PRODUCT_MISMATCH` | 检查客户端配置 |
| 已吊销 | `LRM_LIC_REVOKED` | 立即停用 |
| 已过期且不可访问 | `LRM_LIC_EXPIRED` | 引导续费；不要靠心跳续命 |
| 需签到 | `LRM_LIC_CHECKIN_REQUIRED` | 先 `check-in` 再重试 |

## 定期签到

策略规则可包含 `checkin_interval_seconds`（合法范围 1 到 315360000）。省略则关闭签到。有效间隔来自签发时冻结的快照，策略热更新不会改变已签发许可证。续期不会重置或延长 `next_checkin_at`。

```http
POST /api/v1/licenses/{license_id}/check-in
```

请求体必须为空。服务端用自己的 UTC 时钟写入 `last_checkin_at`，并计算下一次截止。管理员或本证的 LT/MT 可调用；跨许可证的令牌按 404 隔离。

逾期后，校验会返回 `deny_code=LRM_LIC_CHECKIN_REQUIRED`。新的占座、签发令牌、离线证、密钥轮换和租约心跳都会被拒绝，但恢复性签到、解绑和释放租约仍然可用。不要用续期或心跳绕过签到。

未启用签到时仍可能返回 200，且 `checked_in` 为 `false`，时间字段为 `null`。`DRAFT`、`SUSPENDED`、`REVOKED`、`RETIRED`、`EXPIRED` 不可签到。

## 机器与进程心跳

节点锁定且策略启用机器心跳时，客户端应周期调用 `POST /api/v1/machines/{machine_id}/ping-heartbeat`（别名 `/ping`）。进程占用则调用 `POST /api/v1/processes/{process_id}/ping`。

服务端清理逻辑由 Worker 执行，见 [Worker 与运行参数](/config/workers)。客户端只负责在窗口内续期，不要把过期后的无限心跳当成续期手段。许可证到期后的拒绝码是 `LRM_LIC_EXPIRED`，与租约自身的 `LRM_LEASE_EXPIRED` 不同。

## 运行中复验建议

1. 固定产品 ID 与稳定指纹，周期调用校验（间隔由产品决定，例如数分钟）。
2. `allowed` 且占用 `held`：更新本地授权状态与到期展示。
3. 明确拒绝：按 `deny_code` 分支；不得静默忽略。
4. 超时、连接失败、5xx、429：脱敏诊断，遵守 `Retry-After` 与退避；维持失败计数，不能改为无限期离线放行（除非你已实现并验收了离线证路径）。
5. “连续 N 次失败后退出进程”是**客户端策略**，服务端不会替你杀进程。

## 组合

| 组合 | 说明 |
| --- | --- |
| 校验 + 首次绑定 | 见 [激活](/integration/activate) 状态机 |
| 校验 + 权益 | 缺权益 `LRM_DEC_ENTITLEMENT_MISSING` |
| 校验 + 版本/校验和 | 命中后可更新 `license.last_validated_version` / `last_validated_checksum` |
| 校验 + 离线证 | 联网复验与 CRL；离线窗不替代吊销后的停用义务 |
| 校验 + 升级检查 | 彼此独立，见 [发行与升级](/integration/releases) |
