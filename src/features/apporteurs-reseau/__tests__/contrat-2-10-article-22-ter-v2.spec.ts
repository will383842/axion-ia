import { describe, expect, it } from "vitest";

import { formulesInterdites } from "../challenge-textes-interdits";
import { CONTRAT_V2_MARKDOWN } from "../contrat-v2";
import {
  ARTICLE_22_TER_V2_MARKDOWN,
  CONTRAT_V2_10_MARKDOWN,
  CONTRAT_V2_9_MARKDOWN,
  CONTRAT_VERSION_2_10,
  CONTRAT_VERSION_EN_SERVICE,
  gabaritDuContrat,
} from "../contrat-v2-9";
import { ARTICLE_22_TER_V2 } from "../page-equipe-regles";
import { GRILLE_DE_LA_VERSION, grilleDeLaCommande } from "../regles";
import { regleDe } from "../regle-attribution";

const ANCRE = "### Article 23 — Déclarations de l'Apporteur";
const AVANT = new Date("2026-12-01T10:00:00Z");
const APRES = new Date("2026-12-02T10:00:00Z");

describe("contrat 2.10 : article 22 ter v2", () => {
  it("(a) l'article figure une fois, avant l'article 23", () => {
    const texte = CONTRAT_V2_10_MARKDOWN;
    const i = texte.indexOf(ARTICLE_22_TER_V2_MARKDOWN);
    expect(i).toBeGreaterThan(0);
    expect(texte.indexOf(ARTICLE_22_TER_V2_MARKDOWN, i + 1)).toBe(-1);
    expect(texte.indexOf(ARTICLE_22_TER_V2.titre)).toBe(texte.lastIndexOf(ARTICLE_22_TER_V2.titre));
    expect(i).toBeLessThan(texte.indexOf(ANCRE));
    expect(ARTICLE_22_TER_V2.alineas).toHaveLength(7);
    for (let n = 1; n <= 7; n += 1) expect(texte).toContain(`**22 ter.${n}** `);
  });

  it("(b) retirer l'article redonne le texte 2.8 à l'octet", () => {
    expect(CONTRAT_V2_10_MARKDOWN.replace(ARTICLE_22_TER_V2_MARKDOWN, "")).toBe(
      CONTRAT_V2_MARKDOWN,
    );
  });

  it("(c) le gabarit 2.9 est inchangé, 2.10 est servi pour « 2.10 », le reste rend le 2.8", () => {
    expect(gabaritDuContrat("2.9")).toBe(CONTRAT_V2_9_MARKDOWN);
    expect(gabaritDuContrat(CONTRAT_VERSION_2_10)).toBe(CONTRAT_V2_10_MARKDOWN);
    expect(gabaritDuContrat("2.8")).toBe(CONTRAT_V2_MARKDOWN);
    expect(gabaritDuContrat(undefined)).toBe(CONTRAT_V2_MARKDOWN);
    expect(CONTRAT_V2_9_MARKDOWN).not.toContain(ARTICLE_22_TER_V2.titre);
    expect(CONTRAT_V2_9_MARKDOWN).toContain("Article 22 ter — Ma page dans l'équipe du site");
  });

  it("(d) la grille « 2.10 » est v3, et la commande d'une signature 2.10 a une grille", () => {
    expect(GRILLE_DE_LA_VERSION["2.10"]).toBe("v3");
    const g = grilleDeLaCommande({
      signature: { version: "2.10" },
      declareeAt: AVANT,
      commandeSigneeAt: APRES,
      avenant28EffetAt: null,
    });
    expect(g).toBe("v3");
    expect(g).not.toBeNull();
  });

  it("(e) la règle d'attribution d'une signature 2.10 est celle d'une 2.9", () => {
    expect(regleDe({ version: "2.10" }, true)).toBe(regleDe({ version: "2.9" }, true));
    expect(regleDe({ version: "2.10" }, false)).toBe(regleDe({ version: "2.9" }, false));
  });

  it("(f) aucune formule interdite dans l'article", () => {
    expect(formulesInterdites(ARTICLE_22_TER_V2_MARKDOWN)).toEqual([]);
    expect(formulesInterdites(ARTICLE_22_TER_V2.titre)).toEqual([]);
  });

  it("(g) l'article ne contient pas « Apporteurs d'affaires »", () => {
    expect(ARTICLE_22_TER_V2_MARKDOWN).not.toContain("Apporteurs d'affaires");
    expect(ARTICLE_22_TER_V2_MARKDOWN).toContain("« Collaborateurs »");
  });

  it("l'alinéa 6 garde l'accord et l'avenant indépendants", () => {
    expect(ARTICLE_22_TER_V2.alineas[5]).toContain("sont indépendants l'un de l'autre");
  });

  it("la mise en service reste à 2.9 tant que la bascule n'est pas décidée", () => {
    expect(CONTRAT_VERSION_EN_SERVICE).toBe("2.9");
  });
});
