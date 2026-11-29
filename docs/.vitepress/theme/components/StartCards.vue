<script setup lang="ts">
import { useRouter, withBase } from 'vitepress'

const router = useRouter()
const cards = [
  { kicker: '介绍', title: '核心概念', body: '账户、产品、策略、许可证、权益、设备与激活、席位与租约。', link: '/guide/concepts' },
  { kicker: '介绍', title: '快速开始', body: '用 Compose 或本地进程拉起 API 与控制台，完成健康检查。', link: '/guide/quickstart' },
  { kicker: 'API', title: '接口契约', body: '认证方式、资源模型、已落地端点、错误码与分页约定。', link: '/api/' },
  { kicker: '对接', title: 'SDK 与集成', body: '激活、校验、心跳、离线检验和 Webhook 验签的客户端路径。', link: '/integration/' },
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
