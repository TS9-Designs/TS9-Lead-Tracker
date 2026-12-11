import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        // Libraries go in their own files. They change far less often than the app,
        // so after a deploy the browser keeps them and downloads only the app's code again.
        manualChunks(id) {
          if (id.includes('node_modules/@supabase/') || id.includes('node_modules/iceberg-js/')) return 'supabase'
          if (id.includes('node_modules/')) return 'vendor'
        },
      },
    },
  },
})
