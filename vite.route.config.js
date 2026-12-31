import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// Builds the route trial page on its own, after the main one, so the main page's files stay exactly as they were
// (src/update.js finds new versions by the names of those files)
export default defineConfig({ plugins: [react()], build: { emptyOutDir: false, chunkSizeWarningLimit: 1200, rollupOptions: { input: 'route.html' } } })
