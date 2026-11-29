<script setup lang="ts">
import { computed, ref } from 'vue'

const modes = {
  NODE_LOCKED: {
    label: '节点锁定',
    hint: 'policy_snapshot.mode = NODE_LOCKED。占用模型是绑定 + 席位。',
    steps: [
      '用 License Token 调用 POST /licenses/{id}/machines，提交 fingerprint。',
      '成功返回 201，包含 machine_id、binding_id、席位占用，以及可能出现的一次性 machine_token。',
      '同一许可证与指纹若已有有效绑定，服务端返回现有绑定并置 idempotent=true，席位不再加一。',
      '后续解绑使用 Machine Token：DELETE /licenses/{id}/machines/{machine_id}。',
      '换机使用原子命令 POST /licenses/{id}/migrate-machine，且必须提供 idempotency_key。不要先解绑再激活。',
    ],
  },
  FLOATING: {
    label: '浮动许可',
    hint: 'policy_snapshot.mode = FLOATING。占用模型是租约 + 心跳。',
    steps: [
      'POST /licenses/{id}/leases 获取租约，提交 fingerprint。',
      '响应包含 lease_id、seq、expires_at 与池水位；若已有 OPEN 或 GRACE 租约，则 idempotent=true。',
      '到期前调用 POST /leases/{lease_id}/heartbeat，请求体中的 seq 必须严格大于当前值。',
      '退出时 DELETE /leases/{lease_id} 释放；对已关闭租约再次释放是幂等成功。',
      '节点锁定许可证不能取租，浮动许可证不能按席位绑定，否则返回 LRM_LEASE_MODE_DENIED。',
    ],
  },
} as const

const mode = ref<'NODE_LOCKED' | 'FLOATING'>('NODE_LOCKED')
const step = ref(0)
const current = computed(() => modes[mode.value])

function setMode(next: 'NODE_LOCKED' | 'FLOATING') {
  mode.value = next
  step.value = 0
}
</script>

<template>
  <div class="nx-play">
    <div class="mode-switch" role="tablist" aria-label="策略模式">
      <button type="button" role="tab" :aria-selected="mode === 'NODE_LOCKED'" :class="{ 'is-on': mode === 'NODE_LOCKED' }" @click="setMode('NODE_LOCKED')">NODE_LOCKED</button>
      <button type="button" role="tab" :aria-selected="mode === 'FLOATING'" :class="{ 'is-on': mode === 'FLOATING' }" @click="setMode('FLOATING')">FLOATING</button>
    </div>
    <p class="mode-hint">{{ current.hint }}</p>
    <ol>
      <li v-for="(s, i) in current.steps" :key="s" :class="{ 'is-on': i === step }">
        <button type="button" @click="step = i">
          <span>{{ String(i + 1).padStart(2, '0') }}</span>
          {{ s }}
        </button>
      </li>
    </ol>
  </div>
</template>
