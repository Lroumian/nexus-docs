<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Content, inBrowser, useData, useRoute, useRouter, withBase } from 'vitepress'
import NxNav from './components/NxNav.vue'
import NxSidebar from './components/NxSidebar.vue'
import NxOutline from './components/NxOutline.vue'
import NxSearch from './components/NxSearch.vue'
import NxHero from './components/NxHero.vue'
import PortalCapabilities from './components/PortalCapabilities.vue'
import LifecycleFlow from './components/LifecycleFlow.vue'
import NxNotFound from './components/NxNotFound.vue'
import { flattenSidebar, samePath } from './nav'

const { page, frontmatter, theme, site } = useData()
const route = useRoute()
const router = useRouter()

const isHome = computed(() => frontmatter.value.layout === 'home')
const isNotFound = computed(() => page.value.isNotFound === true)
const searchOpen = ref(false)
const menuOpen = ref(false)
const progress = ref(0)

const items = computed(() => flattenSidebar(theme.value.sidebar || {}, route.path, site.value.base))

const neighbors = computed(() => {
  const list = items.value
  const i = list.findIndex((it) => samePath(it.link, route.path, site.value.base))
  return {
    prev: i > 0 ? list[i - 1] : undefined,
    next: i >= 0 && i < list.length - 1 ? list[i + 1] : undefined,
  }
})

watch(
  () => route.path,
  () => {
    menuOpen.value = false
    searchOpen.value = false
    if (inBrowser) window.scrollTo({ top: 0 })
  },
)

function onScroll() {
  if (!inBrowser) return
  const el = document.documentElement
  const max = el.scrollHeight - el.clientHeight
  progress.value = max > 0 ? el.scrollTop / max : 0
}


function onKey(e: KeyboardEvent) {
  const meta = e.metaKey || e.ctrlKey
  if (meta && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    searchOpen.value = !searchOpen.value
  } else if (e.key === 'Escape') {
    searchOpen.value = false
    menuOpen.value = false
  }
}

onMounted(() => {
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('keydown', onKey)
})

onUnmounted(() => {
  if (!inBrowser) return
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div class="nx" :class="{ 'is-home': isHome, 'is-missing': isNotFound }">
    <div class="nx-progress" :style="{ width: `${progress * 100}%` }" />
    <a class="skip" href="#main">跳到正文</a>
    <NxNav
      :menu-open="menuOpen"
      @open-search="searchOpen = true"
      @toggle-menu="menuOpen = !menuOpen"
    />
    <div class="nx-shell">
      <div class="nx-backdrop" :class="{ 'is-open': menuOpen }" @click="menuOpen = false" />
      <NxSidebar v-if="!isHome && !isNotFound" :open="menuOpen" @close="menuOpen = false" />
      <main id="main" class="nx-main">
        <NxHero v-if="isHome && !isNotFound" />
        <LifecycleFlow v-if="isHome && !isNotFound" />
        <PortalCapabilities v-if="isHome && !isNotFound" />
        <NxNotFound v-if="isNotFound" />
        <div v-else class="nx-doc nx-page-enter" :key="page.relativePath">
          <Content />
        </div>
        <nav v-if="!isHome && !isNotFound && (neighbors.prev || neighbors.next)" class="nx-pager" aria-label="相邻页面">
          <a v-if="neighbors.prev" :href="withBase(neighbors.prev.link)" class="prev" @click.prevent="router.go(neighbors.prev!.link)">
            <span class="dir">上一页</span>
            <span class="ttl">{{ neighbors.prev.text }}</span>
          </a>
          <span v-else />
          <a v-if="neighbors.next" :href="withBase(neighbors.next.link)" class="next" @click.prevent="router.go(neighbors.next!.link)">
            <span class="dir">下一页</span>
            <span class="ttl">{{ neighbors.next.text }}</span>
          </a>
        </nav>
        <footer class="nx-foot">
          <span>Nexus / LRM Licensing 产品文档</span>
          <span>文档内容对应官方仓库已落地契约；生产验收尚未完成。</span>
        </footer>
      </main>
      <NxOutline v-if="!isHome && !isNotFound" />
    </div>
    <NxSearch v-if="searchOpen" @close="searchOpen = false" />
  </div>
</template>
