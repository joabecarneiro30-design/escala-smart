import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// base './' faz o site funcionar em qualquer nome de repositório do GitHub Pages.
// `vite build --mode unico` gera um único index.html, que abre com dois cliques.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), ...(mode === 'unico' ? [viteSingleFile()] : [])],
  build: { outDir: mode === 'unico' ? 'dist-unico' : 'dist', chunkSizeWarningLimit: 1200 },
}))
