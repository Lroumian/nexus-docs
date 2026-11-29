<script setup lang="ts">
import { computed } from 'vue'
import { useData, useRoute, useRouter, withBase } from 'vitepress'
import { flattenSidebar, sectionOf, samePath } from '../nav'

defineProps<{ open: boolean }>()
defineEmits<{ close: [] }>()

const { theme, site } = useData()
const route = useRoute()
const router = useRouter()
const items = computed(() => flattenSidebar(theme.value.sidebar || {}, route.path, site.value.base))
const section = computed(() => sectionOf(route.path, site.value.base))

function active(link: string) {
  return samePath(link, route.path, site.value.base)
}

function go(link: string, e: Event) {
  e.preventDefault()
  router.go(link)
}
</script>

<template>
  <aside class="nx-side" :class="{ 'is-open': open }" :aria-hidden="!open && undefined">
    <p class="nx-side-label">{{ section.text }}</p>
    <nav :aria-label="section.text + '目录'">
      <a
        v-for="(item, i) in items"
        :key="item.link"
        :href="withBase(item.link)"
        :class="{ 'is-active': active(item.link) }"
        @click="go(item.link, $event)"
      >
        <span class="idx">{{ String(i + 1).padStart(2, '0') }}</span>
        <span>{{ item.text }}</span>
      </a>
    </nav>
  </aside>
</template>
