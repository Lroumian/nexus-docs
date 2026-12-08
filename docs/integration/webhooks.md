# Webhook

Nexus 可以向你的接收地址投递已签名的出站事件。管理面使用 `/api/v1/webhooks` 创建端点、轮换密钥、查看投递并重试事件。`POST /webhooks/{id}/ping` 只用于同步探测，不会排空正式投递队列；定时投递必须运行 [Webhook Worker](/config/workers)。

不要在未验签的情况下根据 JSON 正文授予权益。

## 接收方验签

官方 SDK 将算法约定为 HMAC-SHA256。请按以下顺序校验：

1. 读取 `X-LRM-Timestamp`（Unix **秒**）。若与当前时间相差超过 300 秒，拒绝。
2. 保留原始 POST 正文字节，不要重新序列化。构造规范字符串：`{timestamp}.{event_id}.` + 原始正文。
3. 用端点共享密钥计算 HMAC-SHA256，并与 `X-LRM-Signature` 比较。签名格式为 `v1=<hex>`，比较时使用恒定时间算法。
4. 校验成功后再按 `X-LRM-Event-Id` 去重。重试可能带有**新的**时间戳和新的签名，但 `event_id` 与正文相同。

Python SDK 示例：

```python
from lrm_sdk import verify_webhook_signature, verify_webhook_request

ok = verify_webhook_signature(
    secret=webhook_secret,
    timestamp=int(headers["X-LRM-Timestamp"]),
    event_id=headers["X-LRM-Event-Id"],
    raw_body=raw_body,
    signature_header=headers["X-LRM-Signature"],
)
# 或：ok = verify_webhook_request(webhook_secret, headers, raw_body)
```

创建或轮换端点密钥时，明文只返回一次，请立即安全存储。

## 公钥读取

若接收流程需要账户的 webhook 用途公钥，可调用无需认证的：

- `GET /api/v1/webhook-public-keys/{account_id}/current?alg=...`
- `GET /api/v1/webhook-public-keys/{account_id}/kids/{kid}`

未知身份与非 webhook 用途的材料统一返回 `LRM_KEY_NOT_FOUND`。该接口有独立的来源与账户限流。

## 怎么用（管理面）

1. `POST /api/v1/webhooks` 创建端点并保存返回的共享密钥（只出现一次）。
2. 确保 [Webhook Worker](/config/workers) 在运行，否则事件不会按队列投递。
3. 用 `POST /webhooks/{id}/ping` 做连通性探测（同步，不排空正式队列）。
4. 查看 `/webhooks/{id}/deliveries` 或 `/webhook-deliveries`；失败时对事件 `POST /webhook-events/{event_id}/retry`。
5. 需要轮换时调用 `rotate-secret`，立即替换接收方保存的密钥。

## 组合

| 组合 | 说明 |
| --- | --- |
| Webhook + 许可证生命周期 | 可用于同步吊销/签发等到你的业务系统，但**不能**代替客户端在线校验。 |
| Webhook + 升级 | 升级检查成功路径可能发出 `release.upgraded` 类事件（以实现为准）；接收方仍须验签。 |
| Webhook + 限流 | 公钥读取接口有独立来源/账户限流；正式投递依赖 Worker 与目标可达性。 |

