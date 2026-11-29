---
layout: home
title: 介绍
---

Nexus 是 **LRM Licensing** 授权平台的产品名。它面向需要自托管、并希望自己定义授权规则的软件团队：不必为每一款应用单独搭建授权后端。

平台采用模块化单体：React / TypeScript 控制台、FastAPI API、PostgreSQL、Redis 与后台 Worker。权威 API 前缀为 `/api/v1`，交互式契约可在服务启动后查看 `/docs` 与 `/openapi.json`。

## 从这里开始

<StartCards />

## 阅读说明

本站只描述官方产品仓库中**已经落地**的能力。完整的 OpenAPI 以运行中的服务为准。Nexus 仍在持续开发，生产环境联调与安全验收尚未完成；请把开发密钥留在本地，不要用于生产。

后续可按顺序阅读：[核心概念](./guide/concepts) → [快速开始](./guide/quickstart) → [典型流程](./guide/flows)。
