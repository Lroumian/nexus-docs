<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useData } from 'vitepress'

type Header = { level: number; title: string; slug: string; children?: Header[] }

const { page } = useData()
const headers = computed(() => flatten(page.value.headers || []))
const active = ref('')

function flatten(list: Header[], acc: Header[] = []): Header[] {
  for (const h of list) {
    if (h.level === 2 || h.level === 3) acc.push(h)
    if (h.children) flatten(h.children, acc)
  }
  return acc
}

function onScroll() {
  const marks = headers.value
    .map((h) => document.getElementById(h.slug))
    .filter((el): el is HTMLElement => !!el)
  const y = window.scrollY + 96
  let current = marks[0]?.id || ''
  for (const el of marks) {
    if (el.offsetTop <= y) current = el.id
  }
  active.value = current
}

onMounted(() => {
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
})
onUnmounted(() => window.removeEventListener('scroll', onScroll))
</script>

<template>
  <aside v-if="headers.length" class="nx-outline">
    <p class="nx-outline-label">本页目录</p>
    <nav aria-label="本页目录">
      <a
        v-for="h in headers"
        :key="h.slug"
        :href="'#' + h.slug"
        :class="['depth-' + h.level, { 'is-active': active === h.slug }]"
      >{{ h.title }}</a>
    </nav>
  </aside>
</template>
