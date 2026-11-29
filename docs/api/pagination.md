# 分页与约定

列表接口普遍使用偏移分页，而不是游标包装对象。

## 查询参数

以 `GET /api/v1/products` 与 `GET /api/v1/licenses` 为例：

| 参数 | 约束 | 默认 | 说明 |
| --- | --- | --- | --- |
| `limit` | 1–200 的整数 | `50` | 本页条数 |
| `offset` | 大于等于 0 的整数 | `0` | 跳过的条数 |

响应是资源对象数组，例如 `LicenseOut[]` 或 `ProductOut[]`，没有额外的 `total` / `next` 信封。需要下一页时把 `offset` 增加本次 `limit`；若返回数量小于 `limit`，通常表示已经到末尾。

许可证列表还支持一组过滤参数，包括 `status`、`product`、`policy`、`owner`、`user`、`machine`、`group`、`assigned`、`activated`、`suspended`、`expiring`、`expired` 以及 `group_id`。部分派生状态与元数据过滤会在 SQL 条件之后于内存中窗口化处理，过滤语义不变。

租约列表使用 `include_closed`（默认 `false`）。许可证下的机器列表默认 `include_quarantined=true`，以便管理面获取隔离设备的 `machine_id`。

## 其他约定

- 时钟以服务端 UTC 为准。心跳、过期、签到都不接受客户端传入的业务时间。签到接口若带上额外字段（例如 `now`）会返回 422。
- 同一许可证加同一指纹的重复激活，以及同一许可证加同一机器上已有的 `OPEN`/`GRACE` 租约，会返回现有记录并置 `idempotent=true`。
- 元数据过滤若被支持，以查询字符串的形式传递；形状限制见 [资源模型](/api/resources)。
- 入站请求受来源与全局限流保护，默认值见 [环境变量](/config/environment)。
