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
  "entitlements": ["feature.a"]
}
```

按许可证密钥时调用 `POST /api/v1/licenses/validate-by-key`，把 `license_key` 放在请求体中；密钥不得放入 `Authorization`。该接口可以不带 Bearer。

HTTP 始终为 200。根据 `decision` 分支：

- `allow` / `grace`：`allowed` 为真，业务可用或处于宽限。
- `deny` / `expired`：查看 `deny_code`。
- 认证、参数或传输错误才走 HTTP 4xx/5xx 与 `LrmError` 一类的客户端异常。

通过校验不等于已经绑定、持有租约、完成续期或持有离线证。客户端不要在本地重算期限或权利。

策略若要求心跳但机器尚未开始，`deny_code` 可能为 `LRM_ACT_HEARTBEAT_NOT_STARTED`，应先调用 `POST /api/v1/machines/{machine_id}/ping-heartbeat`。若心跳已超时，则为 `LRM_ACT_HEARTBEAT_DEAD`。

## 定期签到

策略规则可包含 `checkin_interval_seconds`（合法范围 1 到 315360000）。省略则关闭签到。有效间隔来自签发时冻结的快照，策略热更新不会改变已签发许可证。续期不会重置或延长 `next_checkin_at`。

```http
POST /api/v1/licenses/{license_id}/check-in
```

请求体必须为空。服务端用自己的 UTC 时钟写入 `last_checkin_at`，并计算下一次截止。管理员或本证的 LT/MT 可调用；跨许可证的令牌按 404 隔离。

逾期后，校验会返回 `deny_code=LRM_LIC_CHECKIN_REQUIRED`。新的占座、签发令牌、离线证、密钥轮换和租约心跳都会被拒绝，但恢复性签到、解绑和释放租约仍然可用。不要用续期或心跳绕过签到。

## 机器与进程心跳

节点锁定且策略启用机器心跳时，客户端应周期调用 `POST /api/v1/machines/{machine_id}/ping-heartbeat`（别名 `/ping`）。进程占用则调用 `POST /api/v1/processes/{process_id}/ping`。

服务端清理逻辑由 Worker 执行，见 [Worker 与运行参数](/config/workers)。客户端只负责在窗口内续期，不要把过期后的无限心跳当成续期手段。许可证到期后的拒绝码是 `LRM_LIC_EXPIRED`，与租约自身的 `LRM_LEASE_EXPIRED` 不同。
