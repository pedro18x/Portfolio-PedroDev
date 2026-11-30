import { defineConfig, devices } from "@playwright/test";

/**
 * Regression coverage for the pack: real pointer and touch gestures against
 * a running server. Point BASE_URL at a production build (the rsync mirror
 * on :3457 by default); nothing here builds or starts anything inside the
 * worktree, so a running `next dev` is never disturbed.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.BASE_URL ?? "http://127.0.0.1:3457",
    channel: "chrome",
    headless: true,
    // Headless Chrome has no GPU here; software WebGL keeps the scene real.
    launchOptions: {
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
    },
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        channel: "chrome",
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "phone",
      use: { ...devices["Pixel 7"], channel: "chrome", defaultBrowserType: "chromium" },
    },
    {
      // Pure Node checks (no page, so no browser): the reducer, the data
      // path, geometry. Seconds; `npm run test:unit`.
      name: "unit",
      testDir: "./tests/unit",
    },
  ],
});
