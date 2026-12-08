# SDK 概览

Nexus 在官方产品仓库的 `sdk/` 目录提供多语言客户端，命令面与错误码与服务端协议保持一致。仓库内的语言矩阵文档可能滞后，请以各 SDK 目录的 README 和实际代码为准。

## 已提供的客户端

| 语言 | 路径 | 说明 |
| --- | --- | --- |
| Python | `sdk/python` | 包名 `lrm-sdk`（导入 `lrm_sdk`），当前文档版本 0.3.8，需要 Python 3.12+ |
| TypeScript | `sdk/typescript` | 包名 `@lrm/licensing-sdk`，面向 Node 24+，使用原生 `fetch`，无运行时依赖 |
| Go | `sdk/go` | 模块在 `sdk/go`，覆盖激活、租约、校验与离线验签等主路径 |
| .NET | `sdk/dotnet` | 仓库内另有客户端实现，能力范围以其 README 为准 |
| Java | `sdk/java` | 仓库内另有客户端实现，能力范围以其 README 为准 |

这些 SDK 目前从产品仓库本地安装或引用，而不是作为已发布的公共包来保证版本。Python 示例：

```bash
cd sdk/python
python3 -m venv .venv
.venv/bin/pip install -e ".[dev]"
```

环境变量常用 `LRM_BASE_URL`（例如 `http://127.0.0.1:8000`）、`LRM_LICENSE_TOKEN` 或 `LRM_ACCESS_TOKEN`，以及激活后的 `LRM_MACHINE_TOKEN`。若走许可证密钥头认证，由应用自己安全注入密钥，不要用环境变量示例密钥冒充生产机密。

## 共同约定

- 产品路径优先使用 License Token 引导，激活或取租后改用 Machine Token；当策略为 `LICENSE` / `MIXED` 时也可使用 `Authorization: License <密钥>`，见 [认证](/api/authentication)。
- 不要把管理员 JWT 编译进终端用户应用。Python SDK 在客户端路径上使用管理员 JWT 时会发出一次性弃用警告，但当前版本仍会发送请求。
- 错误码统一为 `LRM_*`，HTTP 错误体见 [错误码](/api/errors)；校验业务拒绝看 `deny_code`。
- 指纹采集与规范化由客户端完成；协议只约束字段长度与账户内唯一性。
- `allow_override` 在产品面必须为 `false`。
- 在线校验响应不是带独立签名的旧协议报文；需要离线信任时走离线证验签。

## 文档地图

1. [激活与占用](/integration/activate)：节点锁定、浮动租约与换机。
2. [校验与心跳](/integration/validate)：在线校验、签到与心跳。
3. [离线检验](/integration/offline)：签发、验签顺序与吊销列表。
4. [发行与升级](/integration/releases)：升级检查与授权路径的关系。
5. [Webhook](/integration/webhooks)：接收方验签。

功能级总览与组合剧本见 [功能详解](/guide/features)。
