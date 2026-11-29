<script setup lang="ts">
import { computed } from 'vue'
import { useData, useRoute, useRouter, withBase } from 'vitepress'
import { sectionOf, sections } from '../nav'

defineProps<{ menuOpen: boolean }>()
defineEmits<{ 'open-search': []; 'toggle-menu': [] }>()

const { isDark, site } = useData()
const route = useRoute()
const router = useRouter()
const current = computed(() => sectionOf(route.path, site.value.base))

function go(link: string, e: Event) {
  e.preventDefault()
  router.go(link)
}

function toggleTheme() {
  isDark.value = !isDark.value
}
</script>

<template>
  <header class="nx-nav">
    <button class="nx-icon-btn nx-menu-btn" type="button" :aria-expanded="menuOpen" aria-label="打开导航" @click="$emit('toggle-menu')">
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" stroke-width="1.4" />
      </svg>
    </button>
    <a class="nx-brand" :href="withBase('/')" @click="go('/', $event)">
      <img :src="withBase('/images/mark.svg')" alt="" />
      <span class="meta">
        <span class="kicker">LRM Licensing</span>
        <span class="word">Nexus</span>
      </span>
    </a>
    <nav class="nx-sections" aria-label="栏目">
      <a
        v-for="s in sections"
        :key="s.link"
        :href="withBase(s.link)"
        :class="{ 'is-active': current.link === s.link }"
        @click="go(s.link, $event)"
      >{{ s.text }}</a>
    </nav>
    <div class="nx-nav-tools">
      <button class="nx-search-btn" type="button" aria-label="搜索文档" @click="$emit('open-search')">
        <span class="label">搜索文档</span>
        <kbd class="keys-mac">⌘K</kbd><kbd class="keys-pc">Ctrl K</kbd>
      </button>
      <button class="nx-icon-btn" type="button" :aria-label="isDark ? '切换到浅色模式' : '切换到深色模式'" @click="toggleTheme">
        <svg v-if="isDark" width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="1.6" />
          <path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
        <svg v-else width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M16 14.5A6.5 6.5 0 0 1 9.5 8c0-.6.08-1.18.22-1.74A8 8 0 1 0 17.74 14.28 6.4 6.4 0 0 1 16 14.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
        </svg>
      </button>
      <a class="nx-icon-btn" href="https://github.com/Lroumian/nexus-docs" target="_blank" rel="noreferrer" aria-label="GitHub 仓库">
        <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 0C3.58 0 0 3.58 0 8a8 8 0 0 0 5.47 7.59c.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82A7.7 7.7 0 0 1 8 3.8c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
        </svg>
      </a>
    </div>
  </header>
</template>
