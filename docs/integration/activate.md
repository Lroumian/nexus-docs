# 激活与占用

先读取 `GET /api/v1/licenses/{license_id}`（或校验响应中的 `license.mode`），根据 `policy_snapshot.mode` 选择路径。交叉调用会得到 `LRM_LEASE_MODE_DENIED`。

凭证选择见 [认证](/api/authentication)：默认策略用 License Token；若策略为 `LICENSE` / `MIXED`，也可用 `Authorization: License <密钥>`。

## 节点锁定

```http
POST /api/v1/licenses/{license_id}/machines
Authorization: Bearer lrm_lt_…
Content-Type: application/json
```

```json
{
  "fingerprint": "device-stable-id",
  "name": "studio-a",
  "platform": "linux"
}
```

可选字段：`owner_id`、`group_id`、`fingerprint_components`、`cores`、`memory_bytes`、`disk_bytes`、`ip`、`hostname`、`metadata`。策略配置了资源上限时需提供对应测量值；测量值由客户端报告，不代表硬件可信证明。

非默认环境建议带：

```http
X-LRM-Environment: <environment-key>
```

成功为 `201`，响应形状 `MachineActivateOut`：

| 字段 | 说明 |
| --- | --- |
| `machine_id` / `binding_id` | 机器与绑定 ID |
| `fingerprint` / `name` | 回显 |
| `seats_occupied` / `effective_max_seats` | 席位水位 |
| `idempotent` | 同证同指纹已有有效绑定时为 `true`，席位不加一 |
| `machine_token` | 一次性 Machine Token 明文；幂等重放不再返回 |

解绑：

```http
DELETE /api/v1/licenses/{license_id}/machines/{machine_id}
Authorization: Bearer lrm_mt_…
```

用 License Token 解绑会返回 `LRM_AUTH_SCOPE_DENIED`；官方 Python SDK 会在发请求前本地拒绝。

席位耗尽时返回 `LRM_SEAT_EXHAUSTED`。换机应使用原子接口，不要自行「先解绑再激活」：

```http
POST /api/v1/licenses/{license_id}/migrate-machine
```

```json
{
  "from_machine_id": "55555555-5555-5555-5555-555555555555",
  "to_fingerprint": "new-device-fp",
  "to_name": "laptop-2",
  "idempotency_key": "unique-client-key"
}
```

`idempotency_key` 必填（1–128 字符）。可用管理员 JWT、本证 License Token 或**旧机器**的 Machine Token。浮动许可证不能走换机接口。窗口内次数耗尽为 `LRM_ACT_TRANSFER_LIMIT`。策略 `max_transfers=0` 且未开启无限换机时，应改为管理员处理迁移。

## 浮动租约

```http
POST /api/v1/licenses/{license_id}/leases
Authorization: Bearer lrm_lt_…
```

```json
{ "fingerprint": "device-stable-id", "name": "render-node" }
```

若策略设置了 CPU、内存或磁盘上限，请求中需要带上对应的 `cores`、`memory_bytes`、`disk_bytes`。还可以传 `process_key` / `process_name` 以区分进程占用。

响应（`LeaseOut`）包含 `lease_id`、`machine_id`、`state`、`seq`、`last_heartbeat_at`、`expires_at`、`leases_open`、`effective_max_concurrent`、`idempotent`，以及可能出现的一次性 `machine_token`。

本地保存 `lease_id` 与 `seq`。续期：

```http
POST /api/v1/leases/{lease_id}/heartbeat
Authorization: Bearer lrm_mt_…
```

```json
{ "seq": 2, "fingerprint": "device-stable-id" }
```

每次把 `seq` 设为上次成功值加一，或使用服务端返回值加一。`seq` 落后时返回 `LRM_LEASE_SEQ_STALE`，**不要**刷新本地到期时间。`fingerprint` 可选，若提供则必须与租约机器一致，否则 `LRM_LEASE_OWNER_MISMATCH`。

退出时 `DELETE /api/v1/leases/{lease_id}`。对已关闭租约再次释放是幂等成功。运维可用 `POST /leases/reclaim` 回收过期租约，这不是终端客户端的主路径。

## 推荐客户端状态机（节点锁定）

```text
key = secure_load_credential()          # license key 或 LT
fingerprint = stable_machine_fingerprint()
result = validate_by_key_or_id(…)

if result.allowed and result.occupancy.status == "held":
    accept(result)
elif result.deny_code == "LRM_ACT_NOT_BOUND":
    activate(license_id, fingerprint)
    result = validate_again(…)
    require result.allowed and occupancy.held
else:
    reject_or_handle_transport(result)
```

要点：

- 只有明确的未绑定码才触发激活；指纹不匹配、产品不匹配、吊销、过期等不得当成“去激活试试”。
- 激活成功后必须再校验；不要把 HTTP 201 单独当成业务已授权（仍可能随后被暂停/吊销策略影响——以再次校验为准）。
- `machine_token` 若后续不做解绑/心跳，应安全丢弃，禁止写日志。

## 进阶组合

| 组合 | 说明 |
| --- | --- |
| 激活 + 严格策略 | `strict=true` 时，即使不传指纹，无占用的证在校验也会 `LRM_ACT_NOT_BOUND`。 |
| 激活 + 资源上限 | 缺少 `cores` 等可能导致激活失败；校验阶段超额为 `LRM_ACT_RESOURCE_EXCEEDED`。 |
| 激活 + 隔离 | 隔离机器拒绝新占用：`LRM_ACT_QUARANTINED`。 |
| 换机 + 幂等 | 同键同体重放成功且可 `idempotent=true`；同键异体 `LRM_IDEM_PAYLOAD_MISMATCH`。 |
| 浮动 + 进程 | 取租时带进程键，再对进程 ping；与证级 `max_processes` 联动。 |

## Python 示例

```python
from lrm_sdk import Client

client = Client(base_url="http://127.0.0.1:8000", token="lrm_lt_…")
# 节点锁定
activation = client.activate(license_id, fingerprint="device-stable-id")
client.use_token(activation.machine_token)

# 浮动
lease = client.acquire_lease(license_id, fingerprint="device-stable-id")
client.heartbeat(lease.lease_id, seq=lease.seq + 1)
client.release_lease(lease.lease_id)
```

具体方法名以该语言 SDK 的 README 为准。TypeScript 与 Go 客户端覆盖同一命令面的已落地部分。
