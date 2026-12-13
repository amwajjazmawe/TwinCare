import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const repositoryName = process.env.GITHUB_REPOSITORY?.split('/').at(-1)
const isGitHubUserSite = repositoryName?.toLowerCase().endsWith('.github.io')

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: repositoryName && !isGitHubUserSite ? `/${repositoryName}/` : '/',
})
