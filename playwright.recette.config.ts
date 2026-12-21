// Recette en lecture seule des pages apporteurs, jouée contre une adresse réelle (production par défaut).
// Jamais lancée par la CI : `playwright.config.ts` ignore `tests/e2e/recette-prod`.
// Lancer : pnpm exec playwright test -c playwright.recette.config.ts
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e/recette-prod",
  testMatch: "**/*.spec.ts",
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  reporter: [["list"]],
  outputDir: "test-results-recette",
  use: {
    baseURL: process.env["RECETTE_BASE_URL"] ?? "https://axion-ia.com",
    actionTimeout: 15_000,
    navigationTimeout: 45_000,
    locale: "fr-FR",
    trace: "off",
    video: "off",
    screenshot: "off",
    ...(process.env["PW_CHROMIUM"]
      ? { launchOptions: { executablePath: process.env["PW_CHROMIUM"] } }
      : {}),
  },
});
