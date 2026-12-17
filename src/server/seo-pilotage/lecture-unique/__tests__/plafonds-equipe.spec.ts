import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PLAFOND_MENSUEL_EQUIPE_USD, PLAFOND_PASSAGE_EQUIPE_USD } from "../plafonds-equipe";

const RACINE = path.resolve(__dirname, "../../../../..");
const yml = readFileSync(path.join(RACINE, ".github/workflows/seo-equipe-api.yml"), "utf8");

// P-autonomie-3/4 : les plafonds ne sont plus écrits dans le workflow (dépôt public) mais lus dans les secrets
// SEO_EQUIPE_PLAFOND_PASSAGE_USD et SEO_EQUIPE_PLAFOND_MENSUEL_USD. La valeur des secrets n'est pas lisible
// ici : le miroir de plafonds-equipe.ts se tient à la main, et ce test garde seulement la forme.
describe("plafonds de l'équipe SEO", () => {
  it("les constantes miroir sont des nombres positifs, le passage sous le mois", () => {
    expect(PLAFOND_PASSAGE_EQUIPE_USD).toBeGreaterThan(0);
    expect(PLAFOND_MENSUEL_EQUIPE_USD).toBeGreaterThan(0);
    expect(PLAFOND_PASSAGE_EQUIPE_USD).toBeLessThanOrEqual(PLAFOND_MENSUEL_EQUIPE_USD);
  });
  it("le workflow lit les plafonds dans les secrets, jamais en clair", () => {
    expect(yml).toContain("secrets.SEO_EQUIPE_PLAFOND_PASSAGE_USD");
    expect(yml).toContain("secrets.SEO_EQUIPE_PLAFOND_MENSUEL_USD");
    expect(yml).not.toMatch(/PLAFOND_(PASSAGE|MENSUEL)_USD:\s*"\d/);
  });
});
