# 典型流程

本节把已落地的命令串成几条常见路径。所有路径都以 `/api/v1` 为前缀。时间以服务端 UTC 为准。

<FlowPlayground />

## 管理面准备

1. `POST /auth/login` 获取管理员 JWT。
2. 创建产品 `POST /products`，创建策略 `POST /policies`，必要时发布策略。
3. 创建客户 `POST /customers`。
4. 创建许可证草稿 `POST /licenses`，再 `POST /licenses/{license_id}/issue` 签发。
5. 如需产品面凭证，由管理员调用 `POST /licenses/{license_id}/client-tokens` 铸造 License Token。明文只返回一次。

不要把管理员 JWT 写进终端用户应用。产品客户端应使用 License Token / Machine Token，或经你自己的服务端代理。

## 节点锁定：激活与解绑

适用于 `policy_snapshot.mode = NODE_LOCKED`。

1. 客户端用 License Token 调用 `POST /licenses/{license_id}/machines`，提交设备 `fingerprint`。
2. 成功返回 `201`，包含 `machine_id`、`binding_id`、席位占用，以及一次性 `machine_token`（若走客户端令牌引导）。
3. 同一许可证与指纹若已有有效绑定，服务端返回现有绑定并置 `idempotent=true`，席位不会再加一。
4. 客户端保存 Machine Token，后续解绑使用它：`DELETE /licenses/{license_id}/machines/{machine_id}`。
5. 换机不要先解绑再激活——服务端仍会计入滚动窗口，也可能在已经释席后拒绝。应使用原子命令 `POST /licenses/{license_id}/migrate-machine`，且必须提供 `idempotency_key`。

席位耗尽时激活返回 `LRM_SEAT_EXHAUSTED`。请改走换机命令，不要盲目重试。

## 浮动许可：租约与心跳

适用于 `policy_snapshot.mode = FLOATING`。

1. `POST /licenses/{license_id}/leases` 获取租约，提交 `fingerprint`。
2. 响应包含 `lease_id`、`seq`、`expires_at` 以及当前池水位；若已有 `OPEN` 或 `GRACE` 租约，则 `idempotent=true`。
3. 在到期前调用 `POST /leases/{lease_id}/heartbeat`，请求体中的 `seq` 必须**严格大于**当前值，否则返回 `LRM_LEASE_SEQ_STALE` 且不刷新 TTL。
4. 退出时 `DELETE /leases/{lease_id}` 释放；对已关闭租约再次释放是幂等成功。
5. 运维可用 `POST /leases/reclaim` 回收过期租约，这不是终端客户端的主路径。

节点锁定许可证不能取租，浮动许可证不能按席位绑定，否则返回 `LRM_LEASE_MODE_DENIED`。

## 在线校验

`POST /licenses/{license_id}/validate` 与 `POST /licenses/validate-by-key` 始终返回 HTTP 200 的业务判定。`decision` 可为 `allow`、`deny`、`grace` 或 `expired`。业务拒绝不会改成 4xx；HTTP 错误只用于认证、参数或传输问题。

通过校验并不表示已经绑定、持有租约、完成续期或持有离线证。客户端不应在本地重算期限或权利。

若策略启用了定期签到，到达 `next_checkin_at` 后校验会给出 `deny_code=LRM_LIC_CHECKIN_REQUIRED`。应调用空请求体的 `POST /licenses/{license_id}/check-in`，由服务端写入签到时间；不要靠续期或心跳绕过。

## 离线使用

1. 在线时调用 `POST /licenses/{license_id}/offline-certificates` 签发离线证。`ttl_seconds` 可选，且不得超过 7 天。
2. 产品面必须保持 `allow_override=false`，让服务端按许可证与策略快照签发。
3. 客户端在本地完成验签：没有「代客户端验签」的 HTTP 接口。公钥通过 `GET /signing-keys/current/public` 或 `GET /signing-keys/{kid}/public` 获取。
4. 需要吊销感知时，可同步吊销列表后再本地校验。详见 [离线检验](/integration/offline)。

## 生命周期运维

- 暂停 / 恢复：`POST /licenses/{license_id}/suspend`、`/resume`；`/reinstate` 也可用于恢复。
- 续期：管理员调用 `POST /licenses/{license_id}/renew`，必填 `period_id` 与带时区的 `expires_at`。这不是 License Token 或 Machine Token 的自助接口。
- 吊销：`POST /licenses/{license_id}/revoke`。
- 心跳清理：由 Worker 周期执行，管理员也可手动触发 `POST /machines/heartbeat-cull` 与 `POST /processes/heartbeat-cull`。
