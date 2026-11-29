<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useData, useRouter } from 'vitepress'
import localSearchIndex from '@localSearchIndex'
import MiniSearch from 'minisearch'

const emit = defineEmits<{ close: [] }>()
const router = useRouter()
const { localeIndex } = useData()

const q = ref('')
const input = ref<HTMLInputElement>()
const active = ref(0)
const ready = ref(false)
const results = ref<{ id: string; title: string; titles: string[] }[]>([])
let index: MiniSearch | null = null

onMounted(async () => {
  const loader = localSearchIndex[localeIndex.value] || localSearchIndex.root
  const json = (await loader?.())?.default
  if (json) {
    index = MiniSearch.loadJSON(json, {
      fields: ['title', 'titles', 'text'],
      storeFields: ['title', 'titles'],
      searchOptions: { fuzzy: 0.2, prefix: true, boost: { title: 4, text: 2, titles: 1 } },
    })
  }
  ready.value = true
  await nextTick()
  input.value?.focus()
  document.body.style.overflow = 'hidden'
})

onUnmounted(() => {
  document.body.style.overflow = ''
})

watch(q, (value) => {
  if (!index || !value.trim()) {
    results.value = []
    active.value = 0
    return
  }
  results.value = index.search(value.trim()).slice(0, 12) as any
  active.value = 0
})

const shown = computed(() => results.value)

function parseId(id: string) {
  const [path, hash] = id.split('#')
  return { path: path || '/', hash }
}

function go(id: string) {
  const { path, hash } = parseId(id)
  emit('close')
  router.go(hash ? `${path}#${hash}` : path)
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    active.value = Math.min(active.value + 1, Math.max(shown.value.length - 1, 0))
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    active.value = Math.max(active.value - 1, 0)
  } else if (e.key === 'Enter' && shown.value[active.value]) {
    e.preventDefault()
    go(shown.value[active.value].id)
  } else if (e.key === 'Escape') {
    emit('close')
  }
}

function crumb(r: { title: string; titles: string[] }) {
  return [...(r.titles || []), r.title].filter(Boolean).join(' / ')
}
</script>

<template>
  <div class="nx-cmd" role="dialog" aria-modal="true" aria-label="搜索文档" @keydown="onKey">
    <div class="nx-cmd-dim" @click="emit('close')" />
    <div class="nx-cmd-panel">
      <div class="nx-cmd-bar">
        <span class="nx-cmd-mark" aria-hidden="true">⌕</span>
        <input
          ref="input"
          v-model="q"
          type="search"
          placeholder="搜索介绍、API、配置与对接…"
          aria-label="搜索"
          autocomplete="off"
        />
        <kbd>ESC</kbd>
      </div>
      <div class="nx-cmd-body">
        <p v-if="!q.trim()" class="nx-cmd-hint">输入关键词，按 ↑↓ 选择，Enter 打开。</p>
        <p v-else-if="ready && !shown.length" class="nx-cmd-hint">没有找到结果。</p>
        <ul v-else>
          <li v-for="(r, i) in shown" :key="r.id">
            <button type="button" :class="{ 'is-active': i === active }" @click="go(r.id)" @mouseenter="active = i">
              <strong>{{ r.title }}</strong>
              <span>{{ crumb(r) }}</span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>
