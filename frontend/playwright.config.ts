import { defineConfig, devices } from '@playwright/test'
import { resolve } from 'node:path'

const port = Number(process.env.CIVICSENSE_TEST_PORT ?? '8000')
if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  throw new Error('CIVICSENSE_TEST_PORT must be a port from 1024 to 65535.')
}
const origin = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  timeout: 90000,
  expect: { timeout: 18000 },
  use: { baseURL: origin, trace: 'retain-on-failure' },
  projects: [
    {
      name: 'desktop',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 960 },
      },
    },
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'] },
      testMatch: '**/mobile.spec.ts',
    },
  ],
  webServer: [
    {
      command:
        '"' +
        (process.env.CIVICSENSE_PYTHON || 'python') +
        `" -m uvicorn app.main:app --port ${port}`,
      cwd: resolve('../backend'),
      url: `${origin}/api/config`,
      env: {
        DEMO_MODE: 'true',
        DEMO_REVIEWER: 'true',
        CIVIC_MODEL_PATH: '.data/browser-test-no-model.pt',
        SENTENCE_MODEL_DIRECTORY: '.data/browser-test-no-encoder',
        CORS_ORIGINS: 'http://127.0.0.1:5173',
        DATABASE_URL: 'sqlite:///./.data/e2e_' + Date.now() + '.db',
        DATA_DIR: '.data/e2e_' + Date.now(),
      },
      timeout: 60000,
    },
  ],
})
