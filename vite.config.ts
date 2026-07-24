import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Honor the PORT env var when set (e.g. the Claude preview harness assigns
    // one), otherwise fall back to Vite's default. Without this, `vite` ignores
    // PORT and auto-increments off 5173, so the preview proxy points at the
    // wrong port and shows a blank page.
    port: process.env.PORT ? Number(process.env.PORT) : 5173,
  },
})
