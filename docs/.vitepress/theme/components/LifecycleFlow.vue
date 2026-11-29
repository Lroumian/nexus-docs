<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

const steps = [
  { title: '定义产品与策略', body: '为软件建立产品标识，并用策略约束席位、期限、节点锁定或浮动等规则。' },
  { title: '签发许可证与权益', body: '向客户创建草稿并签发许可证，必要时附上权益，冻结一份策略快照。' },
  { title: '激活设备或取得租约', body: '节点锁定占用席位并绑定设备；浮动模式获取带心跳的租约。' },
  { title: '校验、离线使用或交付', body: '在线校验始终返回业务判定；也可签发离线证，在本地验签后继续使用。' },
]

const active = ref(0)
let timer: number | undefined

function play() {
  timer = window.setInterval(() => {
    active.value = (active.value + 1) % steps.length
  }, 3800)
}

onMounted(() => {
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) play()
})
onUnmounted(() => timer && window.clearInterval(timer))

function pick(i: number) {
  active.value = i
  if (timer) {
    window.clearInterval(timer)
    play()
  }
}
</script>

<template>
  <section class="nx-flow" aria-label="授权生命周期">
    <div class="nx-flow-inner">
      <p class="eyebrow">生命周期</p>
      <ol>
        <li v-for="(s, i) in steps" :key="s.title" :class="{ 'is-active': active === i }">
          <button type="button" @click="pick(i)">
            <span class="idx">{{ String(i + 1).padStart(2, '0') }}</span>
            <strong>{{ s.title }}</strong>
            <p>{{ s.body }}</p>
          </button>
        </li>
      </ol>
      <div class="track" aria-hidden="true">
        <i v-for="(s, i) in steps" :key="s.title" :class="{ on: i <= active }" />
      </div>
    </div>
  </section>
</template>
