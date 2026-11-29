import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import ThemedImage from './ThemedImage.vue'
import './custom.css'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('ThemedImage', ThemedImage)
  },
} satisfies Theme
