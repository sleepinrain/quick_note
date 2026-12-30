import { defineConfig } from "@playwright/test";

const HOST = "127.0.0.1";
const PORT = 4173;
const BASE_URL = `http://${HOST}:${PORT}`;

/**
 * End-to-end tests run against the Vite dev server in browser fallback mode
 * (no Tauri runtime), so they exercise the same UI the desktop app renders.
 *
 * Microsoft Edge is installed on this machine and is used by default through
 * the `msedge` channel (no Playwright browser download required). Playwright's
 * bundled Chromium is installed as well; set `PW_BROWSER=chromium` to run the
 * suite against it instead:
 *
 *   PowerShell: $env:PW_BROWSER = "chromium"; npx.cmd playwright test
 */
const useBundledChromium = process.env.PW_BROWSER === "chromium";

export default defineConfig({
  testDir: "./tests/e2e",
  // Vite ignores `**/test-results/**` by default, so traces/screenshots written
  // here never trigger a dev-server reload or watcher error mid-test.
  outputDir: "./tests/test-results",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // Four local workers keep the multi-window + KaTeX browser tests stable on
  // machines that are also running the desktop app or other development tools.
  workers: process.env.CI ? 1 : 4,
  timeout: 30_000,
  expect: {
    timeout: 7_000,
  },
  reporter: [
    ["list"],
    [
      "html",
      {
        outputFolder: "./tests/playwright-report",
        open: "never",
      },
    ],
  ],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    actionTimeout: 10_000,
    navigationTimeout: 15_000,
  },
  projects: useBundledChromium
    ? [
        {
          name: "chromium",
          use: {
            browserName: "chromium",
          },
        },
      ]
    : [
        {
          name: "msedge",
          use: {
            browserName: "chromium",
            channel: "msedge",
          },
        },
      ],
  webServer: {
    command: `npm.cmd run dev -- --host ${HOST} --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
