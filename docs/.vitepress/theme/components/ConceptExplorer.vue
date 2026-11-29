<script setup lang="ts">
import { ref } from 'vue'

const concepts = [
  { key: 'Account', zh: '租户账户', body: '平台侧多租户边界；持有产品、策略与签发密钥。' },
  { key: 'Customer', zh: '客户', body: '账户下的被授权方（企业或个人）。' },
  { key: 'Product', zh: '产品', body: '可授权的软件或模块集合标识。' },
  { key: 'Policy', zh: '策略', body: '控制席位上限、期限、节点锁定或浮动、宽限、计量等规则模板。' },
  { key: 'License', zh: '许可证', body: '对某客户与产品在策略约束下的授权实例。签发后会冻结一份 policy_snapshot。' },
  { key: 'Entitlement', zh: '权益', body: '许可证上可消费的能力码，例如功能开关或配额键。' },
  { key: 'Machine', zh: '机器 / 设备', body: '客户端运行环境的逻辑身份，由指纹派生。' },
  { key: 'Seat', zh: '席位', body: '节点锁定场景下「占用一个设备位」的配额单位。' },
  { key: 'Lease', zh: '租约', body: '浮动或并发场景下有时效的占用凭证，靠心跳续期。' },
  { key: 'Certificate', zh: '离线证', body: '可在本地校验的签名授权载荷，包含有效期与权利快照。' },
]

const open = ref(0)
</script>

<template>
  <div class="nx-concepts" role="list">
    <button
      v-for="(c, i) in concepts"
      :key="c.key"
      type="button"
      role="listitem"
      class="nx-concept"
      :class="{ 'is-open': open === i }"
      :aria-expanded="open === i"
      @click="open = i"
    >
      <span class="en">{{ c.key }}</span>
      <strong>{{ c.zh }}</strong>
      <p v-show="open === i">{{ c.body }}</p>
    </button>
  </div>
</template>
