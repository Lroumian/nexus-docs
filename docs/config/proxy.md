# 反向代理与 TLS

Caddy 终止 TLS，并把流量反代到 `api:8000`。生产环境中，PostgreSQL、Redis 与 API 容器端口不应映射到主机；默认只开放 Caddy 的 80/443。

## 可信代理

入站限流和请求日志中的客户端 IP 依赖于 `INBOUND_TRUSTED_PROXIES`。Compose 部署应为 Caddy 在内部网络分配固定地址，并把该**精确地址**写入可信代理列表，同时让 API 只加入内部网络。

不要把整个 Docker 或 VPN 网段标为可信。Caddy 应自行设置转发头，并忽略客户端传入的 `X-Forwarded-For`，以免来源被伪造。如果 Caddy 前面还有 CDN，只在 Caddy 的可信代理配置里填写其精确网段。修改内部网段或 Caddy 地址时，必须同步更新 Compose 网络与 `INBOUND_TRUSTED_PROXIES`，并重建网络。

## 证书

配置文件位于 `infrastructure/Caddyfile`。站点名使用 `LRM_HOST`（默认 `localhost`）。

- `CADDY_ACME_EMAIL` 为空：使用内部自签证书，适合本地开发。
- 生产填写真实邮箱：启用 Let's Encrypt ACME。此时 `LRM_HOST` 必须解析到服务器，并开放 80/443。

本地 HTTP 与自签 HTTPS 示例：

```bash
curl -fsS http://127.0.0.1:8080/healthz
curl -fk https://127.0.0.1:8443/healthz
```

如需信任本地根证书，可从 Caddy 容器拷出后再导入系统信任库。排障时可查看 Caddy 日志，或在容器内执行 `caddy validate --config /etc/caddy/Caddyfile`。
