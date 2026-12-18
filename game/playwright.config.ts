import { defineConfig } from '@playwright/test'
const baseURL = 'http://127.0.0.1:8767'
export default defineConfig({
  testDir: './tests',
  timeout: 60000,
  workers: 1,
  use: { baseURL, channel: 'chrome', reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } },
  webServer: {
    cwd: '..',
    command:
      (process.platform === 'win32' ? '.venv\\Scripts\\python.exe' : '.venv/bin/python') +
      ' -m researchvault.game',
    url: baseURL,
    reuseExistingServer: true,
  },
})
