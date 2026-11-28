import { defineConfig, devices } from '@playwright/test'
import { resolve } from 'node:path'

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  timeout: 90000,
  expect: { timeout: 18000 },
  use: { baseURL: 'http://127.0.0.1:8000', trace: 'retain-on-failure' },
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
        '" -m uvicorn app.main:app --port 8000',
      cwd: resolve('../backend'),
      url: 'http://127.0.0.1:8000/api/config',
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
