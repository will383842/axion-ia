import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Verrou : l'écran des boutons « Vue / Réglée / Fausse » n'existe que si la page passe `alertesSeo`.
describe("page pilotage : alertes SEO", () => {
  const source = readFileSync(join(__dirname, "..", "page.tsx"), "utf8");
  it("lit les alertes et les passe à PilotageV2", () => {
    expect(source).toMatch(/await lireAlertesSeo\(\)/);
    expect(source).toMatch(/alertesSeo=\{alertesSeo\}/);
  });
});
