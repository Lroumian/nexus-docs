<script setup lang="ts">
import { withBase } from 'vitepress'

defineProps<{
  light: string
  dark: string
  alt: string
  className?: string
}>()
</script>

<template>
  <div class="hero-banner" :class="className">
    <img class="on-light" :src="withBase(light)" :alt="alt" />
    <img class="on-dark" :src="withBase(dark)" :alt="alt" />
  </div>
</template>
