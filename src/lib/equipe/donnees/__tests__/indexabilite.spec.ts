import { describe, expect, it } from "vitest";
import {
  evaluerCompletude,
  SEUIL_ELEMENTS_PROPRES,
  SEUIL_SIMILARITE_INDEXATION,
  type MembreIndexable,
} from "../indexabilite";
import { SEUIL_SIMILARITE } from "@/server/content-gen/pages-collaborateurs/similarite";

const LONG = "x".repeat(300);

function membre(surcharge: Partial<MembreIndexable> = {}): MembreIndexable {
  return {
    category: "developpeur",
    questionnaireVersion: "v1",
    photoKind: "reelle",
    photoConsentAt: new Date("2026-11-01T10:00:00Z"),
    photoUrl256: "/equipe/photo-256.webp",
    bioMd: null,
    skills: [],
    languages: [],
    categoryAnswers: null,
    linkedinUrl: null,
    linkedinConsentAt: null,
    websiteUrl: null,
    ...surcharge,
  };
}

describe("evaluerCompletude", () => {
  it("le seuil est de 3 éléments propres", () => {
    expect(SEUIL_ELEMENTS_PROPRES).toBe(3);
  });

  it("fiche vide : incomplète, tout ce qui manque est dit", () => {
    const r = evaluerCompletude(membre());
    expect(r.complete).toBe(false);
    expect(r.elementsPropres).toBe(0);
    expect(r.manque.length).toBeGreaterThan(0);
  });

  it("trois éléments propres + vraie photo consentie : complète", () => {
    const r = evaluerCompletude(
      membre({ bioMd: LONG, skills: ["a", "b", "c"], websiteUrl: "https://exemple.fr" }),
    );
    expect(r).toMatchObject({ complete: true, elementsPropres: 3, manque: [] });
  });

  it("sans consentement photo, une photo « reelle » ne compte pas", () => {
    const r = evaluerCompletude(
      membre({
        photoConsentAt: null,
        bioMd: LONG,
        skills: ["a", "b", "c"],
        websiteUrl: "https://exemple.fr",
      }),
    );
    expect(r.complete).toBe(false);
    expect(r.manque.join(" ")).toMatch(/photo/i);
  });

  it("une photo réelle consentie mais sans variante publique n'indexe pas", () => {
    const r = evaluerCompletude(
      membre({
        photoUrl256: null,
        bioMd: LONG,
        skills: ["a", "b", "c"],
        websiteUrl: "https://exemple.fr",
      }),
    );
    expect(r.complete).toBe(false);
  });

  it("un avatar, même avec consentement photo, n'indexe pas", () => {
    const r = evaluerCompletude(
      membre({
        photoKind: "avatar",
        bioMd: LONG,
        skills: ["a", "b", "c"],
        websiteUrl: "https://exemple.fr",
      }),
    );
    expect(r.complete).toBe(false);
  });

  it("deux éléments seulement : incomplète, il en manque un", () => {
    const r = evaluerCompletude(membre({ bioMd: LONG, skills: ["a", "b", "c"] }));
    expect(r.complete).toBe(false);
    expect(r.elementsPropres).toBe(2);
    expect(r.manque.join(" ")).toMatch(/1 élément/);
  });

  it("présentation de 39 caractères ou compétences vides : ne comptent pas", () => {
    const r = evaluerCompletude(membre({ bioMd: "x".repeat(39), skills: ["a", " ", "b"] }));
    expect(r.elementsPropres).toBe(0);
  });

  it("AU25 : une présentation au minimum de « Ma page » compte", () => {
    const r = evaluerCompletude(membre({ bioMd: "x".repeat(40) }));
    expect(r.elements).toContain("presentation");
  });

  it("l'exemple concret exige une réponse de catégorie marquée « exemple » d'au moins 120 caractères", () => {
    const court = evaluerCompletude(membre({ categoryAnswers: { projet_fier: "x".repeat(119) } }));
    const ok = evaluerCompletude(membre({ categoryAnswers: { projet_fier: "x".repeat(120) } }));
    expect(court.elementsPropres).toBe(0);
    expect(ok.elementsPropres).toBe(1);
    // une réponse non marquée « exemple » ne compte pas
    expect(
      evaluerCompletude(membre({ categoryAnswers: { construit: "x".repeat(500) } }))
        .elementsPropres,
    ).toBe(0);
  });

  it("forme réelle { commun, categorie } : categorie.metier_precedent de 40 caractères compte pour le parcours", () => {
    const r = evaluerCompletude(
      membre({
        category: "apporteur",
        categoryAnswers: {
          commun: { apport: "x".repeat(500) },
          categorie: { metier_precedent: "x".repeat(40) },
        },
      }),
    );
    expect(r.elementsPropres).toBe(1);
  });

  it("forme réelle { commun, categorie } : categorie.projet_fier de 120 caractères compte pour l'exemple", () => {
    const r = evaluerCompletude(
      membre({
        categoryAnswers: { commun: {}, categorie: { projet_fier: "x".repeat(120) } },
      }),
    );
    expect(r.elementsPropres).toBe(1);
  });

  it("forme réelle : commun.apport n'est jamais compté", () => {
    const r = evaluerCompletude(
      membre({ categoryAnswers: { commun: { apport: "x".repeat(500) }, categorie: {} } }),
    );
    expect(r.elementsPropres).toBe(0);
  });

  it("le parcours ou les certifications comptent une seule fois, même s'ils sont deux", () => {
    const r = evaluerCompletude(
      membre({ categoryAnswers: { experiences: "x".repeat(40), diplomes: "y".repeat(40) } }),
    );
    expect(r.elementsPropres).toBe(1);
  });

  it("LinkedIn ne compte qu'avec le consentement LinkedIn ; un site personnel https compte sans", () => {
    const sans = evaluerCompletude(membre({ linkedinUrl: "https://www.linkedin.com/in/x" }));
    const avec = evaluerCompletude(
      membre({
        linkedinUrl: "https://www.linkedin.com/in/x",
        linkedinConsentAt: new Date("2026-11-01T10:00:00Z"),
      }),
    );
    const site = evaluerCompletude(membre({ websiteUrl: "https://exemple.fr" }));
    const siteHttp = evaluerCompletude(membre({ websiteUrl: "http://exemple.fr" }));
    expect([sans.elementsPropres, avec.elementsPropres, site.elementsPropres]).toEqual([0, 1, 1]);
    expect(siteHttp.elementsPropres).toBe(0);
  });

  it("une langue autre que le français compte ; le français seul, non", () => {
    expect(evaluerCompletude(membre({ languages: ["Français", "fr"] })).elementsPropres).toBe(0);
    expect(evaluerCompletude(membre({ languages: ["Français", "Anglais"] })).elementsPropres).toBe(
      1,
    );
  });

  it("une catégorie ou une version inconnue ne plante pas et ne gagne aucun point de catégorie", () => {
    const r = evaluerCompletude(
      membre({
        category: "inconnue",
        questionnaireVersion: "v99",
        categoryAnswers: { projet_fier: "x".repeat(500) },
      }),
    );
    expect(r.elementsPropres).toBe(0);
  });

  it("réponses de catégorie mal formées (non objet, valeurs non texte) : ignorées", () => {
    expect(evaluerCompletude(membre({ categoryAnswers: "oups" })).elementsPropres).toBe(0);
    expect(evaluerCompletude(membre({ categoryAnswers: [1, 2] })).elementsPropres).toBe(0);
    expect(
      evaluerCompletude(membre({ categoryAnswers: { projet_fier: 42 } })).elementsPropres,
    ).toBe(0);
  });
});

describe("[DUP-1b] similarité avec une autre page", () => {
  const riche = {
    bioMd: LONG,
    skills: ["a", "b", "c"],
    websiteUrl: "https://exemple.fr",
  };

  it("le seuil est le même que celui de DUP-1a", () => {
    expect(SEUIL_SIMILARITE_INDEXATION).toBe(SEUIL_SIMILARITE);
    expect(SEUIL_SIMILARITE_INDEXATION).toBe(0.3);
  });

  it("0,31 : incomplète, avec le message en français et le pourcentage arrondi", () => {
    const r = evaluerCompletude(membre({ ...riche, similariteMax: 0.31 }));
    expect(r.complete).toBe(false);
    expect(r.manque).toContain(
      "un texte trop proche de celui d'une autre page du site (31 %) : retouchez la présentation ou le parcours",
    );
  });

  it("0,30 pile : incomplète (« 30 % ou plus »)", () => {
    expect(evaluerCompletude(membre({ ...riche, similariteMax: 0.3 })).complete).toBe(false);
  });

  it("0,29 : inchangé", () => {
    const r = evaluerCompletude(membre({ ...riche, similariteMax: 0.29 }));
    expect(r).toMatchObject({ complete: true, manque: [] });
  });

  it("champ absent, null ou 0 : inchangé (compatibilité des appelants)", () => {
    for (const similariteMax of [undefined, null, 0]) {
      const r = evaluerCompletude(membre({ ...riche, similariteMax }));
      expect(r).toMatchObject({ complete: true, manque: [] });
    }
  });
});

describe("evaluerCompletude ne pilote plus l'indexation", () => {
  it("le résultat n'a plus de champ `indexable` : constat informatif seulement", () => {
    const r = evaluerCompletude(membre());
    expect(r).not.toHaveProperty("indexable");
    expect(r.complete).toBe(false);
  });
});
