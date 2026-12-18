import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // the team's parsers live in ../parsers, outside this folder
  server: {
    fs: { allow: ['..'] },
    // /api goes to the backend (node server.js, port 5180): stored reports from Supabase
    proxy: { '/api': 'http://localhost:5180' },
  },
})
