import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => {
  const preview = mode === 'preview' || process.env.VITE_PREVIEW === 'true'
  return {
    base: process.env.VITE_BASE || (preview ? './' : '/'),
    define: preview ? { 'import.meta.env.VITE_PREVIEW': JSON.stringify('true') } : undefined,
    build: { outDir: preview ? 'dist-preview' : 'dist' },
    server: { host: '127.0.0.1', proxy: { '/api': 'http://127.0.0.1:8765' } },
  }
})


