import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL: "http://localhost:3000" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // The tests share one seeded database.
  workers: 1,
  webServer: {
    // Seeding first gives every run the same PGlite data. Stop any running dev server before this.
    command: "pnpm seed --seed 42 && pnpm dev",
    url: "http://localhost:3000",
    reuseExistingServer: false,
    timeout: 120_000,
    env: { LDE_DB: "pglite", DEMO_MODE: "true" },
  },
});
