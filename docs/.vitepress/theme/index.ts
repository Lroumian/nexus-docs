import type { Theme } from 'vitepress'
import Layout from './Layout.vue'
import EndpointSample from './components/EndpointSample.vue'
import ConceptExplorer from './components/ConceptExplorer.vue'
import LicenseStates from './components/LicenseStates.vue'
import FlowPlayground from './components/FlowPlayground.vue'
import StartCards from './components/StartCards.vue'
import ThemedImage from './ThemedImage.vue'
import './styles/tokens.css'
import './styles/base.css'
import './styles/layout.css'
import './styles/doc.css'
import './styles/motion.css'
import './styles/widgets.css'

export default {
  Layout,
  enhanceApp({ app }) {
    app.component('EndpointSample', EndpointSample)
    app.component('ConceptExplorer', ConceptExplorer)
    app.component('LicenseStates', LicenseStates)
    app.component('FlowPlayground', FlowPlayground)
    app.component('StartCards', StartCards)
    app.component('ThemedImage', ThemedImage)
  },
} satisfies Theme
