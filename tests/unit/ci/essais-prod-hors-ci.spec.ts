// Les essais Playwright CONTRE LA PRODUCTION (tests/e2e-prod) ne tournent jamais dans la CI normale,
// et leur garde refuse toute cible hors https://axion-ia.com sans accord explicite.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { ecritureAutorisee, MOTIF_ADRESSE_ESSAI, verifierCible } from "../../e2e-prod/garde";

const racine = process.cwd();
const lire = (f: string) => readFileSync(join(racine, f), "utf8");

describe("essais en production : hors CI", () => {
  it("la config Playwright par défaut ne lit que tests/e2e", () => {
    expect(lire("playwright.config.ts")).toMatch(/testDir:\s*"\.\/tests\/e2e"/);
  });
  it("aucun workflow ne lance tests/e2e-prod ni playwright.prod.config.ts", () => {
    for (const f of ["ci.yml", "nightly.yml", "deploy-coolify.yml", "staging.yml"]) {
      const t = lire(`.github/workflows/${f}`);
      expect(t, f).not.toContain("e2e-prod");
      expect(t, f).not.toContain("playwright.prod.config");
    }
  });
});

describe("garde de cible", () => {
  it("refuse sans BASE_URL, en CI, en http et hors axion-ia.com", () => {
    expect(() => verifierCible({})).toThrow(/BASE_URL/);
    expect(() => verifierCible({ BASE_URL: "https://axion-ia.com", CI: "true" })).toThrow(/CI/);
    expect(() => verifierCible({ BASE_URL: "http://axion-ia.com" })).toThrow(/https/);
    expect(() => verifierCible({ BASE_URL: "https://exemple.com" })).toThrow(/hors axion-ia/);
  });
  it("accepte la prod, et une autre cible seulement avec E2E_PROD_HOTE_LIBRE=1", () => {
    expect(verifierCible({ BASE_URL: "https://axion-ia.com/fr" })).toBe("https://axion-ia.com");
    expect(verifierCible({ BASE_URL: "https://pre.exemple.com", E2E_PROD_HOTE_LIBRE: "1" })).toBe(
      "https://pre.exemple.com",
    );
  });
  it("lecture seule par défaut", () => {
    expect(ecritureAutorisee({})).toBe(false);
    expect(ecritureAutorisee({ E2E_PROD_ECRITURE: "1" })).toBe(true);
  });
  it("n'accepte que des adresses <persona>+essai@", () => {
    expect(MOTIF_ADRESSE_ESSAI.test("camille+essai@exemple.fr")).toBe(true);
    expect(MOTIF_ADRESSE_ESSAI.test("camille@exemple.fr")).toBe(false);
    expect(MOTIF_ADRESSE_ESSAI.test("camille+test@exemple.fr")).toBe(false);
  });
});
