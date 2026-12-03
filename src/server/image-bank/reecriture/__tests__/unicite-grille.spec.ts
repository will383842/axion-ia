import { describe, expect, it } from "vitest";

import { GRILLE, noterFiche, type Agent } from "../grille";
import { controlerUnicite, fragments, jaccard, type FicheComparee } from "../unicite";
import { FICHE_AUDIT, FICHE_DESORDRE } from "./fiches-exemples";

const audit: FicheComparee = { slug: "audit", ...FICHE_AUDIT };
const desordre: FicheComparee = { slug: "desordre", ...FICHE_DESORDRE };

describe("unicité", () => {
  it("mesure des fragments de cinq mots, sans ponctuation ni mots vides", () => {
    expect([...fragments("Le devis, la relance et le tableau à remplir chaque soir !")]).toEqual([
      "devis relance tableau remplir chaque",
      "relance tableau remplir chaque soir",
    ]);
    expect(jaccard(new Set(["a", "b"]), new Set(["b", "c"]))).toBeCloseTo(1 / 3);
    expect(jaccard(new Set(), new Set())).toBe(0);
  });

  it("laisse passer deux fiches différentes, et s'ignore elle-même", () => {
    expect(controlerUnicite(audit, [audit, desordre])).toEqual([]);
  });

  it("refuse une copie en citant la fiche la plus proche", () => {
    const manquements = controlerUnicite({ ...audit, slug: "copie" }, [audit, desordre]);
    expect(new Set(manquements.map((m) => m.champ))).toEqual(
      new Set([
        "title",
        "metaDescription",
        "alt",
        "caption",
        "aiSummary",
        "description",
        "faq",
        "*",
      ]),
    );
    expect(manquements.filter((m) => m.champ !== "*").every((m) => m.proche === "audit")).toBe(
      true,
    );
    expect(manquements.some((m) => m.critere === 11)).toBe(true);
  });

  it("refuse une ouverture de gabarit reprise ailleurs", () => {
    const voisine = {
      ...desordre,
      aiSummary: "L'audit IA d'Axion-IA passe en revue tout autre chose.",
    };
    expect(controlerUnicite(audit, [voisine]).map((m) => [m.champ, m.message])).toEqual([
      ["aiSummary", "ouverture de gabarit"],
    ]);
  });

  it("refuse une question de FAQ identique", () => {
    const voisine = { ...desordre, faq: [audit.faq[0]!] };
    expect(controlerUnicite(audit, [voisine]).map((m) => m.message)).toContain(
      "question de FAQ en double",
    );
  });
});

describe("grille", () => {
  const tousLesAvis = Object.fromEntries(GRILLE.map((c) => [c.numero, true]));
  const avis: Record<Agent, Record<number, boolean>> = {
    fidelite: tousLesAvis,
    seo: tousLesAvis,
    comprehension: tousLesAvis,
  };

  it("compte les trente-six critères du plan, numérotés sans trou", () => {
    expect(GRILLE.map((c) => c.numero)).toEqual(Array.from({ length: 36 }, (_, i) => i + 1));
    expect(GRILLE.filter((c) => c.bloquant).map((c) => c.numero)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 23, 28, 29, 33,
    ]);
  });

  it.each([2, 3, 4])("fait aussi juger le critère %i par l'agent fidelite", (numero) => {
    const note = noterFiche({
      manquements: [],
      uniciteMesuree: true,
      avis: { ...avis, fidelite: { ...tousLesAvis, [numero]: false } },
    });
    expect(note).toEqual({ validee: false, rates: [numero] });
  });

  it("valide seulement la note maximale", () => {
    expect(noterFiche({ manquements: [], uniciteMesuree: true, avis })).toEqual({
      validee: true,
      rates: [],
    });
  });

  it("compte un manquement, un refus d'agent, un avis absent et une unicité non mesurée", () => {
    const manquements = [{ critere: 12, champ: "metaDescription", message: "longueur" }];
    const note = noterFiche({
      manquements,
      uniciteMesuree: false,
      avis: { ...avis, comprehension: { ...tousLesAvis, 29: false } },
    });
    expect(note).toEqual({ validee: false, rates: [12, 29, 33] });
    expect(noterFiche({ manquements: [], uniciteMesuree: true, avis: {} }).rates).toContain(8);
  });
});
