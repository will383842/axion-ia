import { describe, expect, it } from "vitest";

import {
  FORBIDDEN_CLAIMS,
  FORBIDDEN_CLAIMS_SANS_PRIX,
  forbiddenClaimsFor,
} from "../../utils/forbidden-claims";

describe("FORBIDDEN_CLAIMS (contrôle strict)", () => {
  it.each([
    "Demandez votre audit IA à 490 €",
    "Audit dès 1 490 € pour votre PME",
    "Offre à 490 euros",
    "ROI garanti",
    "Résultats garantis en 30 jours",
    "le meilleur outil",
    "Les meilleures pratiques",
    "12 consultants à votre service",
    "douze consultants",
    "Économie de 8 400 €/an",
    "Audit à €490",
    "Audit à € 490",
    "Saves €8,400/year",
    "Économie de 8 k€",
    "Économie de 8k€",
    "The best tool",
    "Best practices",
    "ROI guaranteed",
    "We guarantee results",
    "Money-back guarantees",
    "Nous garantissons le résultat",
    "Il garantit un gain",
    "Pour garantir la qualité",
    "garantie légale",
    "twelve consultants",
    "Two experts on site",
    "ten collaborateurs",
    "twenty collaborators",
    "Frais de déplacement offerts",
    "No travel fees",
  ])("refuse « %s »", (texte) => {
    expect(FORBIDDEN_CLAIMS.test(texte)).toBe(true);
  });

  it.each([
    "dalle de 20 cm",
    "5 heures économisées par semaine",
    "Une équipe de collaborateurs autour d'une table",
    "Tableau de bord IA pour PME",
    "Dirigeant de TPE devant un ordinateur",
    "Un consultant présente un plan",
    "Un expert présente un plan",
    "One expert at a desk",
    "Tableau en bonne place",
    "Equipe de collaborateurs",
    "Déplacement en train",
  ])("accepte « %s »", (texte) => {
    expect(FORBIDDEN_CLAIMS.test(texte)).toBe(false);
  });
});

describe("description : chiffres de cas client tolérés", () => {
  it.each(["évite 8 400 €/an", "de 300 € à 50 € par semaine", "5 heures économisées"])(
    "accepte « %s »",
    (texte) => {
      expect(forbiddenClaimsFor("description").test(texte)).toBe(false);
      expect(FORBIDDEN_CLAIMS_SANS_PRIX.test(texte)).toBe(false);
    },
  );

  it.each(["ROI garanti", "le meilleur outil", "12 consultants"])(
    "refuse toujours « %s »",
    (texte) => {
      expect(forbiddenClaimsFor("description").test(texte)).toBe(true);
    },
  );

  it("applique le contrôle strict aux autres champs", () => {
    expect(forbiddenClaimsFor("alt").test("évite 8 400 €/an")).toBe(true);
    expect(forbiddenClaimsFor("metaDescription").test("audit à 490 €")).toBe(true);
  });
});

describe("champ embeddedTextCaption", () => {
  it("reste exporté et applique le contrôle strict (utilisé par un script de transcription)", () => {
    expect(forbiddenClaimsFor("embeddedTextCaption")).toBe(FORBIDDEN_CLAIMS);
    expect(forbiddenClaimsFor("embeddedTextCaption").test("8 400 €/an")).toBe(true);
  });
});
