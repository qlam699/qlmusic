import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub project Pages URL: https://<user>.github.io/qlmusic/
// If the repo name differs, change `base` to `/${repoName}/`
// For a user site repo (`<user>.github.io`), use `base: '/'`
export default defineConfig({
  plugins: [react()],
  base: '/qlmusic/',
})
