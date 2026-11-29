import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  root: fileURLToPath(new URL('./playground', import.meta.url)),
  plugins: [vue()],
  resolve: {
    alias: {
      '@acdc-awa/cloudscape-vue/board': fileURLToPath(new URL('./src/board/index.ts', import.meta.url)),
      '@acdc-awa/cloudscape-vue/chart': fileURLToPath(new URL('./src/chart/index.ts', import.meta.url)),
      '@acdc-awa/cloudscape-vue/code-editor': fileURLToPath(new URL('./src/code-editor/index.ts', import.meta.url)),
      '@acdc-awa/cloudscape-vue/styles.css': fileURLToPath(new URL('./src/styles.ts', import.meta.url)),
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
  build: {
    outDir: fileURLToPath(new URL('./dist-playground', import.meta.url)),
    emptyOutDir: true,
  },
  server: {
    port: 5175,
    host: '127.0.0.1',
  },
})
