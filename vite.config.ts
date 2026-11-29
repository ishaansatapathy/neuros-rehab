import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// `npm run build:pages` builds for GitHub Pages, where the app lives under /neuros-rehab/.
// Docker and local builds serve it from the root.
export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? '/neuros-rehab/' : '/',
  plugins: [react()],
  server: { port: 3000 },
}))
