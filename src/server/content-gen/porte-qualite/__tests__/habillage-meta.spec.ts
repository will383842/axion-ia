/** Méta-description acceptée de 110 à 160 caractères ; absente ou coupée en cours de phrase : refusée. */
import { describe, expect, it } from "vitest";
import { contenuPorteDepuisEntree } from "../../chaine/branchement/porte-adaptateur";
import type { EntreePorte } from "../../chaine/contrat-porte";
import { controlerHabillage } from "../criteres/habillage";

/** Phrase de `n` caractères exactement, terminée par un point. */
const phrase = (n: number): string => `${"a".repeat(n - 1)}.`;

const raisonsMeta = (meta: string): string[] => {
  const e: EntreePorte = {
    contenuId: "c1",
    titre: "Réduire vos délais de paiement clients grâce à l'automatisation",
    metaDescription: meta,
    corps: "<p>Réponse directe.</p><h2>Section</h2><p>Texte.</p>",
    dossierPreuves: [],
    brief: { requetePrincipale: "délais de paiement", intention: "information" },
    reecrituresFaites: 0,
  };
  const c = contenuPorteDepuisEntree(e, "blog_article", new Date(0))!;
  return controlerHabillage(c).filter((r) => /méta-description/i.test(r));
};

describe("méta-description : bornes 110-160", () => {
  it.each([110, 140, 160])("%i caractères : acceptée", (n) => {
    expect(raisonsMeta(phrase(n))).toEqual([]);
  });
  it.each([109, 161])("%i caractères : refusée", (n) => {
    expect(raisonsMeta(phrase(n)).join(" ")).toContain("il en faut de 110 à 160");
  });
  it("absente : refusée", () => {
    expect(raisonsMeta("").join(" ")).toContain("absente");
  });
  it("coupée en milieu de phrase : refusée", () => {
    const coupee = `${phrase(100)} Et la suite de la phrase qui est coupée au milieu de`;
    expect(coupee.length).toBeGreaterThanOrEqual(110);
    expect(raisonsMeta(coupee).join(" ")).toContain("coupée en cours de phrase");
  });
  it("finie par des points de suspension typographiques : acceptée", () => {
    expect(raisonsMeta(`${"a".repeat(129)}…`)).toEqual([]);
  });
});
