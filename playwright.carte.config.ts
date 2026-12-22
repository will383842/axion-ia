// Config Playwright du CONTRÔLE À L'ÉCRAN de la carte de référence : jamais lancée par la CI (hors `tests/e2e`).
// Lancer : pnpm exec playwright test -c playwright.carte.config.ts
// La page de démonstration (`/fr/design/carte-reference`, fiches fictives) n'existe qu'avec `CARTE_DEMO=1` : le serveur
// de développement est donc lancé ici avec cette variable, sur la base « stub » (aucune base requise).
// Captures JPEG : dossier `CAPTURES_CARTE` (défaut : `test-results/carte-reference`).
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env["CARTE_PORT"] ?? 3100);

export default defineConfig({
  testDir: "./tests/carte-reference",
  timeout: 120_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: "list",
  use: {
    baseURL: process.env["E2E_BASE_URL"] ?? `http://localhost:${PORT}`,
    actionTimeout: 15_000,
    navigationTimeout: 120_000,
    trace: "off",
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
  ...(process.env["E2E_BASE_URL"]
    ? {}
    : {
        webServer: {
          command: `pnpm exec next dev -p ${PORT}`,
          port: PORT,
          reuseExistingServer: true,
          timeout: 240_000,
          env: {
            CARTE_DEMO: "1",
            SKIP_ENV_VALIDATION: "true",
            DATABASE_URL: "postgresql://stub:stub@stub.invalid:5432/stub",
            REDIS_URL: "redis://stub.invalid:6379",
            BULLMQ_DISABLED: "true",
            NEXT_TELEMETRY_DISABLED: "1",
          },
        },
      }),
});
