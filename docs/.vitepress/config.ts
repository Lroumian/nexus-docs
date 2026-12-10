import { defineConfig } from 'vitepress'

const nav = [
  { text: '介绍', link: '/' },
  { text: 'API', link: '/api/' },
  { text: '配置', link: '/config/' },
  { text: '对接', link: '/integration/' },
]

export default defineConfig({
  lang: 'zh-CN',
  title: 'Nexus',
  description: 'Nexus / LRM Licensing 产品文档：介绍、API、配置与对接',
  base: '/nexus-docs/',
  srcDir: '.',
  cleanUrls: true,
  lastUpdated: true,
  ignoreDeadLinks: false,
  appearance: true,
  markdown: {
    headers: { level: [2, 3] },
  },
  head: [
    ['link', { rel: 'icon', href: '/nexus-docs/images/favicon.svg', type: 'image/svg+xml' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.googleapis.com' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' }],
    ['link', { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Noto+Sans+SC:wght@400;500;600;700&family=Noto+Serif+SC:wght@600;700&family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Source+Serif+4:ital,opsz,wght@0,8..60,500;0,8..60,600;0,8..60,700;1,8..60,500&display=swap' }],
    ['meta', { name: 'theme-color', content: '#635bff' }],
    ['meta', { name: 'og:title', content: 'Nexus 文档' }],
    ['meta', { name: 'og:description', content: '自托管软件授权与分发基础设施的产品文档' }],
  ],
  themeConfig: {
    logo: { src: '/images/mark.svg', alt: 'Nexus' },
    siteTitle: 'Nexus',
    nav,
    search: {
      provider: 'local',
      options: {
        translations: {
          button: { buttonText: '搜索文档', buttonAriaLabel: '搜索文档' },
          modal: {
            displayDetails: '显示详情',
            resetButtonTitle: '清除查询',
            backButtonTitle: '关闭搜索',
            noResultsText: '没有找到结果',
            footer: {
              selectText: '选择',
              navigateText: '切换',
              closeText: '关闭',
            },
          },
        },
      },
    },
    sidebar: {
      '/': [
        {
          text: '介绍',
          items: [
            { text: '产品概述', link: '/' },
            { text: '介绍导览', link: '/guide/' },
            { text: '核心概念', link: '/guide/concepts' },
            { text: '功能详解', link: '/guide/features' },
            { text: '管理台功能', link: '/guide/console' },
            { text: '插件系统', link: '/guide/plugins' },
            { text: '设备、组件与分发', link: '/guide/distribution' },
            { text: '快速开始', link: '/guide/quickstart' },
            { text: '学习与引导', link: '/guide/learn' },
            { text: '典型流程', link: '/guide/flows' },
          ],
        },
      ],
      '/guide/': [
        {
          text: '介绍',
          items: [
            { text: '产品概述', link: '/' },
            { text: '介绍导览', link: '/guide/' },
            { text: '核心概念', link: '/guide/concepts' },
            { text: '功能详解', link: '/guide/features' },
            { text: '管理台功能', link: '/guide/console' },
            { text: '插件系统', link: '/guide/plugins' },
            { text: '设备、组件与分发', link: '/guide/distribution' },
            { text: '快速开始', link: '/guide/quickstart' },
            { text: '学习与引导', link: '/guide/learn' },
            { text: '典型流程', link: '/guide/flows' },
          ],
        },
      ],
      '/api/': [
        {
          text: 'API',
          items: [
            { text: '概述', link: '/api/' },
            { text: '认证', link: '/api/authentication' },
            { text: '资源模型', link: '/api/resources' },
            { text: '端点参考', link: '/api/endpoints' },
            { text: '错误码', link: '/api/errors' },
            { text: '分页与约定', link: '/api/pagination' },
          ],
        },
      ],
      '/config/': [
        {
          text: '配置',
          items: [
            { text: '部署概览', link: '/config/' },
            { text: '环境变量', link: '/config/environment' },
            { text: '数据库', link: '/config/database' },
            { text: '反向代理与 TLS', link: '/config/proxy' },
            { text: 'Worker 与运行参数', link: '/config/workers' },
          ],
        },
      ],
      '/integration/': [
        {
          text: '对接',
          items: [
            { text: 'SDK 概览', link: '/integration/' },
            { text: '激活与占用', link: '/integration/activate' },
            { text: '校验与心跳', link: '/integration/validate' },
            { text: '离线检验', link: '/integration/offline' },
            { text: '发行与升级', link: '/integration/releases' },
            { text: 'Webhook', link: '/integration/webhooks' },
          ],
        },
      ],
    },
    socialLinks: [
      { icon: 'github', link: 'https://github.com/Lroumian/nexus-docs' },
    ],
    outline: { label: '本页目录', level: [2, 3] },
    docFooter: { prev: '上一页', next: '下一页' },
    lastUpdated: { text: '更新于' },
    darkModeSwitchLabel: '外观',
    lightModeSwitchTitle: '切换到浅色模式',
    darkModeSwitchTitle: '切换到深色模式',
    sidebarMenuLabel: '菜单',
    returnToTopLabel: '回到顶部',
    footer: {
      message: 'Nexus / LRM Licensing 产品文档',
      copyright: '文档内容对应官方仓库已落地契约；生产验收尚未完成。',
    },
  },
})
