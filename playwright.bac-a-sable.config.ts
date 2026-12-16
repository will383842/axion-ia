// Config Playwright du BAC À SABLE « Pages collaborateurs » : jamais lancée par la CI.
// Lancer : PAGES_COLLABORATEURS_BAC_A_SABLE=1 E2E_BASE_URL=http://localhost:3000 pnpm exec playwright test -c playwright.bac-a-sable.config.ts
import { defineConfig, devices } from "@playwright/test";

import { verifierBacASable } from "./tests/e2e/pages-collaborateurs/outils";

verifierBacASable();

export default defineConfig({
  testDir: "./tests/e2e/pages-collaborateurs",
  timeout: 120_000,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: process.env["E2E_BASE_URL"] ?? "http://localhost:3000",
    actionTimeout: 15_000,
    navigationTimeout: 60_000,
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Navigateur préinstallé quand la version de Playwright du dépôt ne trouve pas le sien.
        ...(process.env["PW_CHROMIUM_PATH"]
          ? {
              launchOptions: {
                executablePath: process.env["PW_CHROMIUM_PATH"],
                args: ["--no-sandbox"],
              },
            }
          : {}),
      },
    },
  ],
});
