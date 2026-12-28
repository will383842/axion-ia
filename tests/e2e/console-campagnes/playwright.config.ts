// Bac à sable seulement : serveur lancé à part sur une base jetable. Voir LISEZ-MOI.md.
import { defineConfig, devices } from "@playwright/test";

const chrome = {
  ...devices["Desktop Chrome"],
  launchOptions: { executablePath: "/opt/pw-browsers/chromium", args: ["--no-sandbox"] },
};

export default defineConfig({
  testDir: ".",
  timeout: 240_000,
  expect: { timeout: 20_000 },
  workers: 1,
  retries: 0,
  reporter: [
    ["list"],
    [
      "json",
      { outputFile: `${process.env["CAPTURES_DIR"] ?? "/tmp/campagnes-captures"}/resultats.json` },
    ],
  ],
  outputDir: `${process.env["CAPTURES_DIR"] ?? "/tmp/campagnes-captures"}/playwright`,
  use: {
    baseURL: process.env["E2E_BASE_URL"] ?? "http://localhost:3000",
    actionTimeout: 30_000,
    navigationTimeout: 180_000,
    trace: "off",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "1440", use: { ...chrome, viewport: { width: 1440, height: 900 } } },
    { name: "390", use: { ...chrome, viewport: { width: 390, height: 844 }, hasTouch: true } },
  ],
});
