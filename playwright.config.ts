import process from 'node:process';
import { defineConfig } from '@playwright/test';

/**
 * Browser tests run against the real production build, so they also prove that
 * the strict security policy doesn't break anything.
 */
const PORT = Number(process.env.E2E_PORT) || 5219;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  retries: 0,
  // One build, many tests at once. Two runs at once would both rebuild dist/.
  fullyParallel: true,
  // Every test draws a 3D scene, and they all share one graphics card.
  workers: 4,
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 720 },
  },
  projects: [
    // Also stands in for Edge, which uses the same engine.
    { name: 'chromium', use: { browserName: 'chromium', channel: 'chromium', launchOptions: { args: ['--enable-unsafe-webgpu', '--use-angle=metal'] }, permissions: ['clipboard-read', 'clipboard-write'] } },
    // Firefox can't grant clipboard access to tests, so it only plays the parts without it.
    { name: 'firefox', use: { browserName: 'firefox' }, grep: /@every-browser/ },
  ],
  webServer: {
    // Types are checked by `pnpm typecheck`, which `pnpm check` runs alongside this.
    command: `pnpm exec vite build && pnpm exec vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
});
