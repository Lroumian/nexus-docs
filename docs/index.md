---
layout: home
title: 介绍
---

Nexus 是 **LRM Licensing** 授权平台的产品名。它面向需要自托管、并希望自己定义授权规则的软件团队：不必为每一款应用单独搭建授权后端。

平台采用模块化单体：React / TypeScript 控制台、FastAPI API、PostgreSQL、Redis 与后台 Worker。权威 API 前缀为 `/api/v1`，交互式契约可在服务启动后查看 `/docs` 与 `/openapi.json`。

## 从这里开始

<StartCards />

## 你能做什么

已经落地的主线包括：

- **管理面**：环境、产品、策略、客户、许可证签发与生命周期（暂停、续期、吊销、密钥轮换）。
- **运行时**：节点锁定激活 / 换机、浮动租约与心跳、在线校验、签到、权益与用量门闸。
- **凭证**：管理员 JWT、License Token / Machine Token，以及策略允许时的许可证密钥头认证。
- **离线与事件**：离线证本地验签、吊销列表、Webhook 出站验签。
- **分发**：发行制品与升级检查（与授权校验相互独立）。

逐项说明、进阶用法与功能组合见 [功能详解与组合用法](/guide/features)。

## 阅读说明

本站只描述官方产品仓库中**已经落地**的能力。完整的 OpenAPI 以运行中的服务为准。Nexus 仍在持续开发，生产环境联调与安全验收尚未完成；请把开发密钥留在本地，不要用于生产。

在线 JSON 校验响应依赖 HTTPS 传输完整性，**不是**带独立响应签名的旧式授权协议；不要把策略里的签名 scheme 理解成 validate 响应已签名。

后续可按顺序阅读：[快速开始](/guide/quickstart) → [学习与引导](/guide/learn) → [核心概念](/guide/concepts) → [功能详解](/guide/features) → [典型流程](/guide/flows)。
