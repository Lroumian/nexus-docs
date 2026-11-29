# 激活与占用

先读取 `GET /api/v1/licenses/{license_id}`，根据 `policy_snapshot.mode` 选择路径。交叉调用会得到 `LRM_LEASE_MODE_DENIED`。

## 节点锁定

```http
POST /api/v1/licenses/{license_id}/machines
Authorization: Bearer lrm_lt_…
Content-Type: application/json
```

```json
{ "fingerprint": "device-stable-id", "name": "studio-a" }
```

成功为 `201`。同一许可证与指纹已有有效绑定时，返回现有记录且 `idempotent=true`，席位不加一。响应中的 `machine_token` 只在首次成功时出现，之后改用 Machine Token 调用：

```http
DELETE /api/v1/licenses/{license_id}/machines/{machine_id}
Authorization: Bearer lrm_mt_…
```

用 License Token 解绑会在服务端返回 `LRM_AUTH_SCOPE_DENIED`；官方 Python SDK 会在发请求前本地拒绝。

席位耗尽时返回 `LRM_SEAT_EXHAUSTED`。换机应使用原子接口，不要自行「先解绑再激活」：

```http
POST /api/v1/licenses/{license_id}/migrate-machine
```

```json
{
  "from_machine_id": "55555555-5555-5555-5555-555555555555",
  "to_fingerprint": "new-device-fp",
  "idempotency_key": "unique-client-key"
}
```

`idempotency_key` 必填。可用管理员 JWT、本证 License Token 或**旧机器**的 Machine Token。浮动许可证不能走换机接口。

## 浮动租约

```http
POST /api/v1/licenses/{license_id}/leases
Authorization: Bearer lrm_lt_…
```

```json
{ "fingerprint": "device-stable-id" }
```

若策略设置了 CPU、内存或磁盘上限，请求中需要带上对应的 `cores`、`memory_bytes`、`disk_bytes`。还可以传 `process_key` / `process_name` 以区分进程占用。

本地保存 `lease_id` 与 `seq`。续期：

```http
POST /api/v1/leases/{lease_id}/heartbeat
Authorization: Bearer lrm_mt_…
```

```json
{ "seq": 2 }
```

每次把 `seq` 设为上次成功值加一，或使用服务端返回值加一。`seq` 落后时不要刷新本地到期时间。退出时 `DELETE /api/v1/leases/{lease_id}`。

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
