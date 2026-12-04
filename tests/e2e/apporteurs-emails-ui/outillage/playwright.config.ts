// Bac à sable seulement (comme apporteurs-ui) : serveur + worker lancés à part, base/Redis/faux services
// et PUITS SMTP locaux (outillage/puits-smtp.mjs). Jamais jouée par la CI (APPORTEUR_BAC_A_SABLE=1 requis).
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "..",
  testMatch: "*.spec.ts",
  timeout: 600_000,
  expect: { timeout: 90_000 },
  workers: 1,
  retries: 0,
  reporter: "list",
  outputDir: "../test-results",
  use: {
    baseURL: process.env["E2E_BASE_URL"] ?? "http://localhost:3000",
    actionTimeout: 90_000,
    navigationTimeout: 180_000,
    trace: "off",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: { executablePath: "/opt/pw-browsers/chromium", args: ["--no-sandbox"] },
      },
    },
  ],
});
