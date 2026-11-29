import { resolve } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import dts from 'vite-plugin-dts'

export default defineConfig({
  plugins: [
    vue(),
    dts({
      tsconfigPath: './tsconfig.build.json',
      include: ['src'],
      outDir: 'dist',
      entryRoot: 'src',
      cleanVueFileName: true,
    }),
  ],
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
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    cssCodeSplit: false,
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.ts'),
        'board/index': resolve(__dirname, 'src/board/index.ts'),
        'chart/index': resolve(__dirname, 'src/chart/index.ts'),
        'code-editor/index': resolve(__dirname, 'src/code-editor/index.ts'),
      },
      formats: ['es'],
      fileName: (_format, entryName) => `${entryName}.js`,
    },
    rollupOptions: {
      external: ['vue', 'codemirror', /^@codemirror\//, /^@lezer\//],
      output: {
        assetFileNames: (assetInfo) => {
          if (assetInfo.names?.some((n) => n.endsWith('.css'))) {
            return 'styles.css'
          }
          return 'assets/[name][extname]'
        },
        chunkFileNames: 'chunks/[name]-[hash].js',
      },
    },
  },
})
