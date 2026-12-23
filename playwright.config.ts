// Pattern adapted from:
// https://github.com/instax-dutta/FactorYG  (playwright.config.ts)
import { defineConfig, devices } from '@playwright/test';

const swiftshader = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:5173', trace: 'on-first-retry' },
  projects: [
    {
      name: 'windows-pc-portrait',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 540, height: 960 },
        launchOptions: { args: swiftshader },
      },
    },
    {
      name: 'android-pixel7',
      use: { ...devices['Pixel 7'], launchOptions: { args: swiftshader } },
    },
  ],
  webServer: {
    command: 'npm run dev -- --port 5173',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
  },
});
