import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  define: { 'import.meta.env.WILD_VERSION': JSON.stringify(process.env.npm_package_version || '2.7.0') },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 950,
    assetsInlineLimit: 0,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
  server: {
    host: '127.0.0.1',
    watch: {
      ignored: [
        '**/checks/**',
        '**/release/**',
        '**/episodes/Wildbound/renders/**',
        '**/episodes/Wildbound/raw/**',
      ],
    },
  },
})
