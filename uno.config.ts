import { createLocalFontProcessor } from '@unocss/preset-web-fonts/local'
import {
  defineConfig,
  presetAttributify,
  presetIcons,
  presetTypography,
  presetWebFonts,
  presetWind4,
  transformerDirectives,
  transformerVariantGroup,
} from 'unocss'

export default defineConfig({
  content: {
    pipeline: {
      include: [
        // 模板类文件（UnoCSS 默认扫描范围）
        /\.(vue|svelte|jsx|tsx|mdx?|astro|elm|php|phtml|html)($|\?)/,
        // 纯 js/ts：composables / utils / strategy-charts 等模块中存在字面量 class
        // （图表高度 h-*、徽章配色等）。新版 UnoCSS 默认管道不含纯 js/ts，
        // 不显式纳入会导致这些样式缺失（如图表高度为 0 整图不显示）。
        /\.(js|mjs|cjs|ts|mts|cts)($|\?)/,
      ],
    },
  },
  theme: {
    colors: {
      'primary': 'var(--theme-primary)',
      'primary-hover': 'var(--theme-primary-hover)',
    },
  },
  shortcuts: [
    // 语义化表面/文本/边框 token：集中定义明暗两套行为，模板中避免裸色值链
    {
      'bg-base': 'bg-white dark:bg-gray-800',
      'bg-secondary': 'bg-gray-50 dark:bg-gray-900',
      'color-base': 'text-gray-900 dark:text-gray-100',
      'color-fade': 'text-gray-500 dark:text-gray-400',
      'border-base': 'border-gray-200 dark:border-gray-700',
      'border-base-strong': 'border-gray-300 dark:border-gray-600',

      // 命名深度层级：模板中禁止裸 z-* 值，堆叠顺序只在这一处维护
      'z-sticky': 'z-10', // 局部粘性内容：表头、吸顶导航、下拉面板、行内提示
      'z-raised': 'z-20', // 高于常规内容的悬浮层：固定角标、悬停抬升
      'z-fab': 'z-30', // 固定悬浮按钮：低于弹窗遮罩，弹窗打开时被覆盖
      'z-overlay': 'z-50', // 通用覆盖层(兼容旧用法)：模态框、遮罩、抽屉
      'z-modal': 'z-50', // 模态框层级
      'z-toast': 'z-[100]', // 全局通知：始终高于弹窗

      // 涨跌语义色(A 股习惯：红涨绿跌)
      'text-up': 'text-red-500 dark:text-red-400',
      'text-down': 'text-green-500 dark:text-green-400',
      'bg-up-soft': 'bg-red-50 dark:bg-red-900/20',
      'bg-down-soft': 'bg-green-50 dark:bg-green-900/20',
    },
    ['btn', 'px-4 py-2 rounded-md inline-flex gap-1 cursor-pointer transition-colors duration-200 ease-in-out items-center justify-center bg-primary text-white hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:bg-gray-600 disabled:op-50 dark:focus-visible:ring-offset-gray-900'],
    ['btn-sm', 'btn px-3! py-1.5! text-sm'],
    ['btn-secondary', 'px-4 py-2 rounded-md inline-flex gap-1 cursor-pointer transition-colors duration-200 ease-in-out items-center justify-center border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:op-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 dark:focus-visible:ring-offset-gray-900'],
    ['btn-danger', 'px-4 py-2 rounded-md inline-flex gap-1 cursor-pointer transition-colors duration-200 ease-in-out items-center justify-center bg-red-600 text-white hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:op-50 dark:focus-visible:ring-offset-gray-900'],
    ['btn-ghost', 'px-4 py-2 rounded-md inline-flex gap-1 cursor-pointer transition-colors duration-200 ease-in-out items-center justify-center bg-transparent text-gray-600 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:op-50 dark:text-gray-300 dark:hover:bg-gray-700'],
    ['input-num', 'input-base font-mono tabular-nums text-center'],
    ['icon-btn', 'inline-flex cursor-pointer items-center justify-center min-h-8 min-w-8 rounded-md op-80 transition-colors hover:op-100 hover:text-primary focus-visible:outline-none focus-visible:op-100 focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:op-50'],
    ['card', 'bg-base rounded-lg shadow-md'],
    ['input-base', 'block w-full px-3 py-2 bg-transparent border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary'],
  ],
  presets: [
    presetWind4({
      preflights: {
        reset: true,
      },
    }),
    presetAttributify(),
    presetIcons({
      scale: 1.2,
    }),
    presetTypography(),
    presetWebFonts({
      themeKey: 'font',
      fonts: {
        sans: 'DM Sans',
        serif: 'DM Serif Display',
        mono: 'Roboto Mono',
      },
      processors: createLocalFontProcessor(),
    }),
  ],
  transformers: [
    transformerDirectives(),
    transformerVariantGroup(),
  ],
})
