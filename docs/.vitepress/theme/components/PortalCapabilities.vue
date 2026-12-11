<script setup lang="ts">
import { ref, computed } from 'vue'
import { withBase } from 'vitepress'

const capabilities = [
  { number: '01', title: '授权生命周期', description: '从产品与策略定义，到许可证签发、续期、暂停和吊销。', link: '/guide/features', label: '探索授权能力', steps: ['产品', '策略', '许可证', '验证'] },
  { number: '02', title: '设备与运行时', description: '管理节点锁定激活、浮动租约、心跳和在线校验。', link: '/integration/activate', label: '了解设备激活', steps: ['应用', '激活', '设备', '心跳'] },
  { number: '03', title: '软件分发', description: '管理发行制品与升级检查，将软件分发与授权校验分别处理。', link: '/guide/distribution', label: '了解分发', steps: ['产品', '发行', '制品', '升级'] },
  { number: '04', title: '开发者接入', description: '通过 API、离线检验与 Webhook 将授权能力接入自己的应用。', link: '/integration/', label: '查看接入指南', steps: ['应用', 'API', '业务逻辑', '事件'] },
]
const state = ref<'active' | 'suspended' | 'revoked'>('active')
const states = [{ value: 'active', label: '有效' }, { value: 'suspended', label: '暂停' }, { value: 'revoked', label: '吊销' }] as const
const allowed = computed(() => state.value === 'active')
</script>

<template>
  <section class="portal-capabilities" aria-labelledby="portal-capabilities-title">
    <header class="portal-heading">
      <span class="portal-eyebrow">PRODUCT CAPABILITIES</span>
      <h2 id="portal-capabilities-title">从授权到分发，掌握软件的生命周期。</h2>
      <p>为需要自托管授权基础设施的软件团队构建。</p>
    </header>
    <article v-for="cap in capabilities" :key="cap.number" class="portal-feature">
      <div class="portal-copy">
        <span class="portal-eyebrow">{{ cap.number }} / NEXUS</span>
        <h3>{{ cap.title }}</h3>
        <p>{{ cap.description }}</p>
        <a :href="withBase(cap.link)">{{ cap.label }} →</a>
      </div>
      <div class="portal-diagram" :aria-label="cap.title + '概念流程'">
        <span v-for="(step, i) in cap.steps" :key="step" class="portal-step">
          <span class="portal-step-index">0{{ i + 1 }}</span>{{ step }}
        </span>
      </div>
    </article>
    <section class="portal-demo" aria-labelledby="portal-demo-title">
      <div>
        <span class="portal-eyebrow">INTERACTIVE CONCEPT</span>
        <h3 id="portal-demo-title">体验许可证状态</h3>
        <p>切换状态，查看简化的授权判断。实际结果还取决于策略、设备和其他条件。</p>
        <div class="portal-controls" role="group" aria-label="许可证状态">
          <button v-for="option in states" :key="option.value" type="button" :aria-pressed="state === option.value" @click="state = option.value">{{ option.label }}</button>
        </div>
      </div>
      <div class="portal-result" aria-live="polite">
        <span>SIMULATION / 非真实 API 响应</span>
        <strong :class="allowed ? 'portal-allowed' : 'portal-denied'">{{ allowed ? '允许访问（假设其他条件满足）' : '拒绝访问' }}</strong>
        <code>license.state = {{ state }}</code>
      </div>
    </section>
  </section>
</template>

<style scoped>
.portal-capabilities{max-width:1120px;margin:0 auto;padding:80px 24px;color:var(--nx-ink);font-family:var(--nx-font-sans)}
.portal-heading{max-width:740px;margin-bottom:48px}
.portal-eyebrow{font-family:var(--nx-font-mono);font-size:11px;letter-spacing:.1em;color:var(--nx-ink-3)}
.portal-heading h2{font-size:clamp(28px,4vw,44px);line-height:1.25;letter-spacing:-.035em;margin:16px 0}
.portal-feature{display:grid;grid-template-columns:1fr 1.2fr;gap:40px;align-items:center;padding:40px 0;border-top:1px solid var(--nx-line)}
.portal-copy h3,.portal-demo h3{font-size:26px;margin:12px 0;line-height:1.35}
.portal-capabilities p{color:var(--nx-ink-2);line-height:1.8;margin:12px 0 20px}
.portal-copy a{color:var(--nx-accent-ink);text-decoration:underline;text-underline-offset:4px}
.portal-diagram{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;background:var(--nx-paper-sunken);padding:24px 16px;border:1px solid var(--nx-line);border-radius:var(--nx-radius)}
.portal-step{display:flex;flex-direction:column;gap:12px;padding:14px 8px;background:var(--nx-paper-elev);border:1px solid var(--nx-line);border-radius:var(--nx-radius);font-size:13px}
.portal-step-index{font:11px var(--nx-font-mono);color:var(--nx-ink-3)}
.portal-demo{display:grid;grid-template-columns:1fr 1fr;gap:32px;padding:32px;border:1px solid var(--nx-line);background:var(--nx-paper-elev);border-radius:var(--nx-radius);margin-top:24px}
.portal-controls{display:flex;gap:8px;flex-wrap:wrap}
.portal-controls button{font:inherit;color:var(--nx-ink);background:var(--nx-paper);border:1px solid var(--nx-line-strong);border-radius:var(--nx-radius);padding:8px 16px;cursor:pointer}
.portal-controls button[aria-pressed=true]{background:var(--nx-accent-soft);border-color:var(--nx-accent);color:var(--nx-accent-ink)}
.portal-controls button:focus-visible,.portal-copy a:focus-visible{outline:2px solid var(--nx-accent);outline-offset:3px}
.portal-result{display:flex;flex-direction:column;justify-content:center;gap:16px;background:var(--nx-paper-sunken);padding:24px;border-radius:var(--nx-radius);overflow-wrap:anywhere}
.portal-result span,.portal-result code{font:12px var(--nx-font-mono);color:var(--nx-ink-2)}
.portal-allowed{color:var(--nx-good)}.portal-denied{color:var(--nx-bad)}
@media(max-width:760px){.portal-capabilities{padding:48px 16px}.portal-feature,.portal-demo{grid-template-columns:1fr;gap:20px}.portal-demo{padding:20px}.portal-diagram{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>
