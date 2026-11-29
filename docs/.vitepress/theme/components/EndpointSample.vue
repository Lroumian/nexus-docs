<script setup lang="ts">
import { computed, ref } from 'vue'

const props = defineProps<{
  method: string
  path: string
  status?: string
  auth?: string
  request?: string
  response?: string
  note?: string
}>()

const tab = ref<'request' | 'response'>(props.request ? 'request' : 'response')
const copied = ref('')

const reqText = computed(() => pretty(props.request))
const resText = computed(() => pretty(props.response))

function pretty(raw?: string) {
  if (!raw) return ''
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}

async function copy(which: 'request' | 'response') {
  const text = which === 'request' ? reqText.value : resText.value
  try {
    await navigator.clipboard.writeText(text)
    copied.value = which
    window.setTimeout(() => {
      if (copied.value === which) copied.value = ''
    }, 1400)
  } catch {
    /* ignore */
  }
}

const methodClass = computed(() => props.method.toLowerCase())
</script>

<template>
  <div class="nx-ep">
    <header>
      <span class="meth" :class="methodClass">{{ method }}</span>
      <code class="path">{{ path }}</code>
      <span v-if="status" class="stat">HTTP {{ status }}</span>
      <span v-if="auth" class="auth">{{ auth }}</span>
    </header>
    <div v-if="request || response" class="tabs">
      <button v-if="request" type="button" :class="{ 'is-on': tab === 'request' }" @click="tab = 'request'">请求</button>
      <button v-if="response" type="button" :class="{ 'is-on': tab === 'response' }" @click="tab = 'response'">响应</button>
      <button class="copy" type="button" @click="copy(tab)">{{ copied === tab ? '已复制' : '复制' }}</button>
    </div>
    <pre v-show="tab === 'request' && request"><code>{{ reqText }}</code></pre>
    <pre v-show="tab === 'response' && response"><code>{{ resText }}</code></pre>
    <p v-if="note" class="note">{{ note }}</p>
    <slot />
  </div>
</template>
