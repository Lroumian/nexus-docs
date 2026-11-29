<script setup lang="ts">
import { onMounted } from 'vue'
import { withBase } from 'vitepress'
import { tryRedirectTrailingSlash } from '../trailingSlash'

const links = [
  { text: '介绍', link: '/' },
  { text: 'API', link: '/api/' },
  { text: '配置', link: '/config/' },
  { text: '对接', link: '/integration/' },
]

onMounted(() => {
  tryRedirectTrailingSlash()
})
</script>

<template>
  <section class="nx-missing" aria-labelledby="nx-missing-title">
    <p class="eyebrow">404</p>
    <h1 id="nx-missing-title">页面不存在</h1>
    <p>没有找到这个地址。它可能已被移动，或链接里多了一个尾斜杠。你可以回到首页，或从下面四个栏目继续阅读。</p>
    <div class="actions">
      <a class="nx-btn nx-btn-primary" :href="withBase('/')">回到首页</a>
    </div>
    <div class="card-grid">
      <a v-for="l in links" :key="l.link" :href="withBase(l.link)">
        <div class="kicker">栏目</div>
        <h3>{{ l.text }}</h3>
        <p>打开 {{ l.text }} 分栏。</p>
      </a>
    </div>
  </section>
</template>
