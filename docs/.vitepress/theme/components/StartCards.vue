<script setup lang="ts">
import { useRouter, withBase } from 'vitepress'

const router = useRouter()
const cards = [
  { kicker: '介绍', title: '核心概念', body: '账户、环境、产品、策略、许可证、权益、设备与激活、席位与租约。', link: '/guide/concepts' },
  { kicker: '介绍', title: '功能详解', body: '每个功能怎么用、进阶配置，以及策略、校验、绑定、过期与升级等组合。', link: '/guide/features' },
  { kicker: '介绍', title: '管理台与插件', body: '团队、组、密钥池、导入导出、日志、指标，以及插件市场、授权与动态配置。', link: '/guide/console' },
  { kicker: 'API', title: '接口契约', body: '认证方式、资源模型、已落地端点、错误码与分页约定。', link: '/api/' },
  { kicker: '对接', title: 'SDK 与集成', body: '激活、校验、心跳、离线检验、升级检查和 Webhook 验签。', link: '/integration/' },
]

function go(link: string, e: Event) {
  e.preventDefault()
  router.go(link)
}
</script>

<template>
  <div class="card-grid">
    <a v-for="c in cards" :key="c.link" :href="withBase(c.link)" @click="go(c.link, $event)">
      <div class="kicker">{{ c.kicker }}</div>
      <h3>{{ c.title }}</h3>
      <p>{{ c.body }}</p>
    </a>
  </div>
</template>
