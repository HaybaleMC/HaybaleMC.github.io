import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/',
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        downloads: fileURLToPath(new URL('./downloads/index.html', import.meta.url)),
      },
    },
  },
})
