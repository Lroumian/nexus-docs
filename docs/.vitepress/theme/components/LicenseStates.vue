<script setup lang="ts">
import { ref } from 'vue'

const states = [
  { id: 'DRAFT', note: '草稿，尚未签发；其上不应存在有效绑定、租约或离线证。' },
  { id: 'TRIAL', note: '试用中。由签发进入。' },
  { id: 'ACTIVE', note: '已签发且在有效期内。' },
  { id: 'GRACE', note: '进入宽限期。' },
  { id: 'SUSPENDED', note: '已暂停；可恢复。' },
  { id: 'EXPIRED', note: '已过期。可由管理面续期回到 ACTIVE，或废弃为 RETIRED。' },
  { id: 'REVOKED', note: '已吊销，不能再回到可用状态。' },
  { id: 'RETIRED', note: '终态归档。' },
]
const cur = ref('ACTIVE')
const found = () => states.find((s) => s.id === cur.value) || states[2]
</script>

<template>
  <div class="nx-states">
    <div class="chips" role="tablist" aria-label="许可证状态">
      <button
        v-for="s in states"
        :key="s.id"
        type="button"
        role="tab"
        :aria-selected="cur === s.id"
        :class="{ 'is-on': cur === s.id, terminal: s.id === 'REVOKED' || s.id === 'RETIRED' }"
        @click="cur = s.id"
      >{{ s.id }}</button>
    </div>
    <p class="state-note"><code>{{ found().id }}</code> — {{ found().note }}</p>
    <p class="state-hint">创建草稿后，Issue 进入 TRIAL 或 ACTIVE。ACTIVE / TRIAL 可进入宽限、过期、暂停或吊销；暂停后可恢复。吊销与废弃不可再变为 ACTIVE、TRIAL 或 GRACE。</p>
  </div>
</template>
