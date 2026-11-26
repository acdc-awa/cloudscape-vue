import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@acdc-awa/cloudscape-vue/board': fileURLToPath(new URL('./src/board/index.ts', import.meta.url)),
      '@acdc-awa/cloudscape-vue/chart': fileURLToPath(new URL('./src/chart/index.ts', import.meta.url)),
      '@acdc-awa/cloudscape-vue': fileURLToPath(new URL('./src/index.ts', import.meta.url)),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        api: 'modern',
        loadPaths: [fileURLToPath(new URL('./src/styles', import.meta.url))],
        additionalData: "@use 'breakpoints' as *;\n",
      },
    },
  },
  test: {
    environment: 'happy-dom',
    globals: true,
    include: ['tests/**/*.test.ts'],
  },
})
