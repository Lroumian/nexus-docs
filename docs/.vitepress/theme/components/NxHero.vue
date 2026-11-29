<script setup lang="ts">
import { useRouter, withBase } from 'vitepress'

const router = useRouter()
function go(link: string, e: Event) {
  e.preventDefault()
  router.go(link)
}
</script>

<template>
  <section class="nx-hero" aria-labelledby="nx-hero-title">
    <div class="orb" aria-hidden="true" />
    <div class="frame" aria-hidden="true">
      <span class="c tl" /><span class="c tr" /><span class="c bl" /><span class="c br" />
    </div>
    <div class="nx-hero-inner">
      <p class="eyebrow">LRM Licensing · 产品文档</p>
      <h1 id="nx-hero-title">Nexus</h1>
      <p class="lede">软件授权与分发基础设施。在一个自托管平台里定义访问规则、管理许可证生命周期，并把软件交付给被授权的客户。</p>
      <div class="actions">
        <a class="nx-btn nx-btn-primary" :href="withBase('/guide/quickstart')" @click="go('/guide/quickstart', $event)">快速开始</a>
        <a class="nx-btn nx-btn-ghost" :href="withBase('/api/')" @click="go('/api/', $event)">浏览 API</a>
        <a class="nx-btn nx-btn-ghost" :href="withBase('/integration/')" @click="go('/integration/', $event)">开始对接</a>
      </div>
    </div>
  </section>
</template>
