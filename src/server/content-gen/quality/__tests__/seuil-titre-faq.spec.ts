import { describe, expect, it } from "vitest";
import {
  detecterDoublonSujet,
  normaliserSujet,
  SEUIL_MOTS_COMMUNS,
  SEUIL_TITRE_PROCHE,
} from "../garde-doublon-sujet";
import { levenshteinSimilarity } from "../dedup-guard";

// Exemples FICTIFS : aucun texte réel du site.
const faq = (titre: string, slug = "") => ({
  titre,
  slug,
  source: "publie" as const,
  genre: "faq" as const,
});

describe("seuil de titre proche : constante nommée, deux côtés", () => {
  it("valeurs documentées", () => {
    expect(SEUIL_TITRE_PROCHE).toBe(0.85);
    expect(SEUIL_MOTS_COMMUNS).toBe(0.75);
  });

  it("au-dessus du seuil : une question de FAQ quasi identique est un doublon", () => {
    const a = "Comment choisir un fournisseur de café ?";
    const b = "Comment choisir un fournisseur de thé ?";
    expect(levenshteinSimilarity(a, b)).toBeGreaterThanOrEqual(SEUIL_TITRE_PROCHE);
    const d = detecterDoublonSujet({ titre: a }, [faq(b)]);
    expect(d?.regle).toBe("titre_proche");
    expect(d?.code).toBe("doublon_publie");
    expect(d?.detail).toContain("question de la FAQ publiée");
  });

  it("sous le seuil : une question de FAQ différente ne bloque pas", () => {
    const a = "Comment choisir un fournisseur de café ?";
    const b = "Quels sont les délais de livraison ?";
    expect(levenshteinSimilarity(a, b)).toBeLessThan(SEUIL_TITRE_PROCHE);
    expect(detecterDoublonSujet({ titre: a }, [faq(b)])).toBeNull();
  });

  it("juste sous le seuil : pas de « titre proche » (au plus une autre règle)", () => {
    const a = "Quel budget prévoir pour former une équipe ?";
    const b = "Quel budget prévoir pour former une équipe aux outils ?";
    const s = levenshteinSimilarity(a, b);
    expect(s).toBeLessThan(SEUIL_TITRE_PROCHE);
    expect(s).toBeGreaterThan(0.75);
    expect(detecterDoublonSujet({ titre: a }, [faq(b)])?.regle).not.toBe("titre_proche");
  });

  it("juste au-dessus du seuil : titre proche", () => {
    const a = "Quel budget prévoir pour former une équipe ?";
    const b = "Quel budget prévoir pour former trois équipes ?";
    expect(levenshteinSimilarity(a, b)).toBeGreaterThanOrEqual(SEUIL_TITRE_PROCHE);
    expect(detecterDoublonSujet({ titre: a }, [faq(b)])?.regle).toBe("titre_proche");
  });

  it("titre identique une fois normalisé (accents, casse, ponctuation) : doublon", () => {
    expect(normaliserSujet("Café ?")).toBe(normaliserSujet("cafe"));
    expect(detecterDoublonSujet({ titre: "Café ?" }, [faq("CAFE")])?.regle).toBe("titre_proche");
  });
});

describe("slugs de FAQ : comparaison normalisée, pas de faux positif", () => {
  const sujet = { titre: "Quel budget prévoir pour former une équipe ?", motCle: "budget former" };

  it("slug vide : la règle « mot-clé dans le slug » ne s'applique pas", () => {
    expect(detecterDoublonSujet(sujet, [faq("Question sans rapport du tout", "")])).toBeNull();
  });

  it("slug aux mots seulement voisins du mot-clé : pas de doublon", () => {
    expect(
      detecterDoublonSujet(sujet, [faq("Autre sujet", "budgets-formation-equipes-anciens")]),
    ).toBeNull();
  });

  it("slug contenant le mot-clé mot pour mot : détecté", () => {
    const d = detecterDoublonSujet(sujet, [
      { titre: "Autre sujet", slug: "guide-budget-former-pme", source: "publie" },
    ]);
    expect(d?.regle).toBe("mot_cle_dans_slug");
  });

  it("le mot-clé n'est pas cherché comme sous-chaîne d'un mot plus long", () => {
    const d = detecterDoublonSujet({ titre: "Sujet distinct A", motCle: "rag" }, [
      { titre: "Autre sujet", slug: "dragon-fragile", source: "publie" },
    ]);
    expect(d).toBeNull();
  });
});
