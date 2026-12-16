// Config Playwright des ESSAIS EN PRODUCTION des pages collaborateurs (10/12/2026).
// JAMAIS lancée par la CI : `playwright.config.ts` ne lit que `tests/e2e`, et cette config
// refuse de se charger sans BASE_URL (garde dans `tests/e2e-prod/garde.ts`).
// Lancer : bash scripts/e2e-prod/lancer.sh [persona] (voir le script pour les variables).
import { defineConfig, devices } from "@playwright/test";

import { verifierCible } from "./tests/e2e-prod/garde";

const cible = verifierCible();

export default defineConfig({
  testDir: "./tests/e2e-prod",
  testMatch: "**/*.spec.ts",
  timeout: 120_000,
  expect: { timeout: 10_000 },
  // Un seul navigateur à la fois : on joue contre la prod, avec ses limites de débit.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report-prod" }]],
  outputDir: "test-results-prod",
  use: {
    baseURL: cible,
    actionTimeout: 15_000,
    navigationTimeout: 45_000,
    // Navigateur imposé (ex. environnement cloud) : PW_CHROMIUM=/chemin/vers/chromium.
    ...(process.env["PW_CHROMIUM"]
      ? { launchOptions: { executablePath: process.env["PW_CHROMIUM"] } }
      : {}),
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    screenshot: "on",
    trace: "off",
    video: "off",
    extraHTTPHeaders: { "x-axion-essai": "tests-reels-2026-12-10" },
  },
  projects: [
    {
      name: "ordinateur",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
});
