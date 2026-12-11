import { defineConfig, devices } from '@playwright/test'

/**
 * Browser tests. They run the app against a pretend Supabase (e2e/fake-supabase.ts), so they need no account,
 * no authenticator code and no network, and never touch real leads.
 */
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:5174',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'computer', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    // --bypass-lock: run alongside your own `npm run dev` on 5173.
    command: 'npx vite --port 5174 --strictPort --bypass-lock',
    url: 'http://localhost:5174',
    reuseExistingServer: !process.env.CI,
    // The address only has to look like Supabase; every request to it is answered by the tests.
    env: { VITE_SUPABASE_URL: 'https://test.supabase.co', VITE_SUPABASE_ANON_KEY: 'test-anon-key' },
  },
})
