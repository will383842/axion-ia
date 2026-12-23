/**
 * Renvois préparés depuis redirections.json : table complète, chaînes suivies, et INACTIFS tant que la clé est éteinte.
 */
import { describe, expect, it } from "vitest";

import { tousLesCas, toutesLesRedirections } from "../chargeur";
import { casConcretsAllumes } from "../cle";
import { casPublies } from "../publication";
import { accueilFinal, renvois301, tableRenvois } from "../redirections";

const catalogue = tousLesCas();
const redirections = toutesLesRedirections();
const table = tableRenvois(redirections, catalogue);
const ids = new Set(catalogue.map((c) => c.id));

describe("table des renvois", () => {
  it("porte les 111 lignes, dont 4 sans cas d'accueil", () => {
    expect(table).toHaveLength(111);
    expect(
      table
        .filter((r) => r.accueil === null)
        .map((r) => r.ancien)
        .sort(),
    ).toEqual(
      redirections
        .filter((r) => r.accueil === null)
        .map((r) => r.ancien)
        .sort(),
    );
    expect(table.filter((r) => r.accueil === null)).toHaveLength(4);
  });

  it("chaque cas d'accueil est un cas du catalogue ; aucun ancien identifiant n'en est un", () => {
    for (const r of table) {
      if (r.accueil !== null) expect(ids.has(r.accueil), r.ancien).toBe(true);
      expect(ids.has(r.ancien), r.ancien).toBe(false);
    }
  });

  it("suit une chaîne jusqu'au cas en vie et coupe une boucle", () => {
    const lignes = [
      { ancien: "ZZ-01", accueil: "ZZ-02", raison: "r", lot: "l" },
      { ancien: "ZZ-02", accueil: "AA-01", raison: "r", lot: "l" },
      { ancien: "ZZ-03", accueil: "ZZ-04", raison: "r", lot: "l" },
      { ancien: "ZZ-04", accueil: "ZZ-03", raison: "r", lot: "l" },
    ];
    expect(accueilFinal("ZZ-01", lignes, new Set(["AA-01"]))).toBe("AA-01");
    expect(accueilFinal("ZZ-03", lignes, new Set(["AA-01"]))).toBeNull();
  });
});

describe("règles 301 préparées", () => {
  it("clé éteinte : aucune règle", () => {
    expect(renvois301(redirections, catalogue, catalogue, false)).toEqual([]);
  });

  it("état réel (clé allumée) : les renvois ne mènent que vers un cas publié", () => {
    expect(casConcretsAllumes()).toBe(true);
    const adresses = casPublies().map((c) => `/fr/cas-concrets/${c.slug}`);
    for (const r of renvois301(redirections, catalogue, casPublies(), casConcretsAllumes()))
      expect(adresses, r.source).toContain(r.destination);
  });

  it("clé allumée : une règle par ancien identifiant dont le cas d'accueil est public, et seulement celles-là", () => {
    const tout = renvois301(redirections, catalogue, catalogue, true);
    expect(tout).toHaveLength(107);
    for (const r of tout) {
      expect(r.statusCode).toBe(301);
      expect(r.source).toMatch(/^\/fr\/cas-concrets\/[a-z]{1,4}-\d{1,3}$/);
      expect(r.destination).toMatch(/^\/fr\/cas-concrets\/[a-z0-9-]+$/);
      expect(r.source).not.toBe(r.destination);
    }
    expect(new Set(tout.map((r) => r.source)).size).toBe(tout.length);
    const accueil = table.find((r) => r.accueil !== null)!;
    const seul = catalogue.filter((c) => c.id === accueil.accueil);
    const partiel = renvois301(redirections, catalogue, seul, true);
    expect(partiel.length).toBeGreaterThan(0);
    for (const r of partiel) expect(r.destination).toBe(`/fr/cas-concrets/${seul[0]!.slug}`);
  });

  it("aucune source ne prend l'adresse d'un cas", () => {
    const slugs = new Set(catalogue.map((c) => `/fr/cas-concrets/${c.slug}`));
    for (const r of renvois301(redirections, catalogue, catalogue, true))
      expect(slugs.has(r.source), r.source).toBe(false);
  });
});
