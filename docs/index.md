---
layout: home
title: 介绍
hero:
  name: Nexus
  text: 软件授权与分发基础设施
  tagline: 在一个自托管平台里定义访问规则、管理许可证生命周期，并把软件交付给被授权的客户。
  actions:
    - theme: brand
      text: 快速开始
      link: /guide/quickstart
    - theme: alt
      text: 浏览 API
      link: /api/
    - theme: alt
      text: 开始对接
      link: /integration/
features:
  - title: 授权
    details: 产品、策略、权益、许可证签发、续期、在线校验与吊销。
  - title: 运行时
    details: 设备指纹、节点锁定席位、浮动租约、进程心跳与用量计量。
  - title: 分发与集成
    details: 发行版本、制品下载、签名 Webhook，以及 Python、TypeScript、Go 等客户端 SDK。
---

<ThemedImage light="/images/nexus-hero-light.svg" dark="/images/nexus-hero-dark.svg" alt="Nexus — 自托管软件授权与分发基础设施" />

Nexus 是 **LRM Licensing** 授权平台的产品名。它面向需要自托管、并希望自己定义授权规则的软件团队：不必为每一款应用单独搭建授权后端。

平台采用模块化单体：React / TypeScript 控制台、FastAPI API、PostgreSQL、Redis 与后台 Worker。权威 API 前缀为 `/api/v1`，交互式契约可在服务启动后查看 `/docs` 与 `/openapi.json`。

<ThemedImage class-name="lifecycle" light="/images/nexus-lifecycle-light.svg" dark="/images/nexus-lifecycle-dark.svg" alt="定义产品与策略，签发许可证与权益，激活设备或租约，然后交付软件" />

## 从这里开始

<div class="card-grid">
  <a href="./guide/concepts">
    <div class="kicker">介绍</div>
    <h3>核心概念</h3>
    <p>账户、产品、策略、许可证、权益、设备与激活、席位与租约。</p>
  </a>
  <a href="./guide/quickstart">
    <div class="kicker">介绍</div>
    <h3>快速开始</h3>
    <p>用 Compose 或本地进程拉起 API 与控制台，完成健康检查。</p>
  </a>
  <a href="./api/">
    <div class="kicker">API</div>
    <h3>接口契约</h3>
    <p>认证方式、资源模型、已落地端点、错误码与分页约定。</p>
  </a>
  <a href="./integration/">
    <div class="kicker">对接</div>
    <h3>SDK 与集成</h3>
    <p>激活、校验、心跳、离线检验和 Webhook 验签的客户端路径。</p>
  </a>
</div>

## 阅读说明

本站只描述官方产品仓库中**已经落地**的能力。完整的 OpenAPI 以运行中的服务为准。Nexus 仍在持续开发，生产环境联调与安全验收尚未完成；请把开发密钥留在本地，不要用于生产。

后续可按顺序阅读：[核心概念](./guide/concepts) → [快速开始](./guide/quickstart) → [典型流程](./guide/flows)。
