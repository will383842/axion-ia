/**
 * Garde-fou — IndexNow ne re-soumet pas le sitemap en masse (constat Bing Webmaster du 07/12/2026 :
 * ~6 000-7 000 URL/jour, 606 500 depuis septembre).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../../..");
const lire = (f: string) => readFileSync(path.join(ROOT, f), "utf8");

describe("IndexNow : pas de re-soumission en masse", () => {
  it("le cron quotidien passe par le calcul « changé seulement », plus par une fenêtre de 7 jours", () => {
    const s = lire("scripts/daily-indexnow-resubmit.ts");
    expect(s).toContain("choisirUrlsAEnvoyer");
    expect(s).toContain("appliquerEnvoi");
    expect(s).not.toMatch(/FRESHNESS_WINDOW/);
  });

  it("le ping de mise en ligne ne renvoie plus les villes ni la galerie", () => {
    const s = lire("scripts/indexnow-ping.ts");
    expect(s).not.toContain("urlsVillesIndexNow");
    expect(s).not.toContain("imageAssetTranslation");
    expect(s).not.toContain("images-fr.xml");
  });

  it("le workflow quotidien conserve l'état d'un passage à l'autre (restauration + sauvegarde)", () => {
    const s = lire(".github/workflows/daily-indexnow-resubmit.yml");
    expect(s).toContain("actions/cache/restore@");
    expect(s).toContain("actions/cache/save@");
    expect(s).toContain("path: .indexnow-etat");
    expect(s).toContain("restore-keys: indexnow-etat-");
    expect(s).toMatch(/key: indexnow-etat-\$\{\{ github\.run_id \}\}/);
  });
});
