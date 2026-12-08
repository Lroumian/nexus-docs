# API 概述

Nexus API 是 FastAPI 模块化单体，产品标题为 **LRM Licensing**。权威前缀为 `/api/v1`（由 `API_PREFIX` 配置，默认即此值）。同一组路由也会挂到服务根路径，文档与 SDK 一律以 `/api/v1` 为准。

服务启动后可访问：

| 地址 | 用途 |
| --- | --- |
| `GET /health` 或 `GET /healthz` | 存活与基础数据库探活，始终 HTTP 200 |
| `GET /openapi.json` | 机器可读契约 |
| `GET /docs`、`GET /redoc` | 交互式参考 |

完整字段、可选过滤器与管理面细节以运行中的 OpenAPI 为准。本站整理的是已经落地的主要契约：认证、资源模型、常用端点、错误码与分页。

## 调用约定

- 请求与响应使用 JSON。时间字段为 UTC。
- 业务错误体统一为：

```json
{ "detail": { "code": "LRM_SEAT_EXHAUSTED", "message": "…" } }
```

- 变更类客户端命令的幂等规则写在具体端点中。通用 HTTP `Idempotency-Key` 头尚未作为统一机制实现；离线证签发可在请求体里带 `idempotency_key`，换机则在请求体中必填该字段。
- 可用 `X-LRM-Environment` 指定环境作用域（环境 key 或标识）。
- 产品面除 `Bearer` LT/MT 外，在策略允许时还可使用 `Authorization: License <密钥>`；只读按密钥校验走 `POST /licenses/validate-by-key`。详见 [认证](/api/authentication)。
- 在线校验业务拒绝仍为 HTTP 200，原因在 `deny_code`；不要与 4xx 认证错误混淆。

## 接下来

1. [认证](/api/authentication)：管理员 JWT 与客户端令牌。
2. [资源模型](/api/resources)：账户内主要对象。
3. [端点参考](/api/endpoints)：已落地的主要路径。
4. [错误码](/api/errors) 与 [分页](/api/pagination)。
