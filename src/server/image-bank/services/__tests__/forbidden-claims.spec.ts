import { describe, expect, it } from "vitest";

import {
  FORBIDDEN_CLAIMS,
  FORBIDDEN_CLAIMS_HORS_GRENOBLE,
  forbiddenClaimsFor,
} from "../../utils/forbidden-claims";

describe("FORBIDDEN_CLAIMS (contrôle strict)", () => {
  it.each([
    "Demandez votre audit IA à 490 €",
    "Audit dès 1 490 € pour votre PME",
    "Offre à 490 euros",
    "ROI garanti",
    "Résultats garantis en 30 jours",
    "Gain garanti",
    "Garantie de résultat",
    "Satisfait ou remboursé",
    "Nous garantissons le résultat",
    "Il garantit un gain",
    "le meilleur outil",
    "Les meilleures pratiques",
    "12 consultants à votre service",
    "douze consultants",
    "Une équipe de 12 consultants",
    "Une équipe de douze collaborateurs",
    "12 collaborateurs experts",
    "Économie de 8 400 €/an",
    "Audit à €490",
    "Audit à € 490",
    "Saves €8,400/year",
    "Économie de 8 k€",
    "Économie de 8k€",
    "The best tool",
    "ROI guaranteed",
    "We guarantee results",
    "Money-back guarantees",
    "twelve consultants",
    "Frais de déplacement offerts",
    "No travel fees",
    "Le numéro un de l'IA",
    "Numéro 1 des cabinets",
    "Le n°1 du marché",
    "Le n° 1 du marché",
    "The number one firm",
    "Le leader de l'IA",
    "Leader du marché",
    "La solution la plus performante",
    "Le plus rapide du marché",
    "The most powerful tool",
    "Axion IA OÜ",
    "Société OÜ",
    "Cabinet basé en Estonie",
    "Company in Estonia",
    "+30 % de CA",
    "-40 % de charges",
    "Résultats en x10",
    "Gagnez 10x",
    "Audit dès 490",
    "Audit dès 490.",
    "Offre dès 490 HT",
    "Leader de la formation",
    "Un leader du secteur",
    "x10",
    "x10 sur votre productivité",
    "Productivité x3 pour la PME",
    "10x plus vite",
    "-5 %",
    "- 15 % des PME",
    "Un leader reconnu",
    "Axion-IA, une leader",
    "490",
    "dès 490 par mois",
    "Audit à 490, sur site",
    "Offre 490 par personne",
    "Tarif : 490.",
    "490 - tout compris",
  ])("refuse « %s »", (texte) => {
    expect(FORBIDDEN_CLAIMS.test(texte)).toBe(true);
  });

  it.each([
    "dalle de 20 cm",
    "5 heures économisées par semaine",
    "Une équipe de collaborateurs autour d'une table",
    "Deux collaborateurs autour d'une table",
    "Three collaborators in a meeting",
    "Two experts on site",
    "Tableau de bord IA pour PME",
    "Dirigeant de TPE devant un ordinateur",
    "Un consultant présente un plan",
    "Un expert présente un plan",
    "One expert at a desk",
    "Tableau en bonne place",
    "Equipe de collaborateurs",
    "Déplacement en train",
    "Garantir la confidentialité des données",
    "Garantie",
    "garantie légale",
    "Pour garantir la qualité",
    "Pour une meilleure lisibilité",
    "Best practices",
    "Le plus souvent, un tableau de bord",
    "Réunion dès 9 h",
    "Ouvert dès 8h30",
    "Accessible dès 10 salariés",
    "Utile dès 50 employés",
    "Disponible dès 1er janvier",
    "Le leader de son équipe",
    "Un manager, leader de son équipe",
    "Une grille 3 x 4",
    "Panneau 3x4",
    "Serveur x86",
    "Ouvert dès 2026",
    "Le chef d'équipe présente le plan",
    "Des collaborateurs expliquent le tableau de bord",
    "Un dirigeant ouvre une boîte de stockage",
    "Un leader de son équipe",
    "Un leader d'équipe",
    "Une salle de 1 490 places",
    "Référence 1490",
    "Commune de 490 000 habitants",
    "Visuel 490 x 300",
    "Visuel 800x490",
    "Bannière de 490 px",
    "Standard 04 76 490 12 34",
    "Dossier 12490",
  ])("accepte « %s »", (texte) => {
    expect(FORBIDDEN_CLAIMS.test(texte)).toBe(false);
  });
});

describe("description : aucun montant toléré", () => {
  it.each(["audit à 490 €", "évite 8 400 €/an", "de 300 € à 50 € par semaine"])(
    "refuse « %s »",
    (texte) => {
      expect(forbiddenClaimsFor("description").test(texte)).toBe(true);
    },
  );

  it.each(["ROI garanti", "le meilleur outil", "12 consultants"])(
    "refuse toujours « %s »",
    (texte) => {
      expect(forbiddenClaimsFor("description").test(texte)).toBe(true);
    },
  );

  it("accepte une description sans promesse", () => {
    expect(forbiddenClaimsFor("description").test("5 heures économisées par semaine")).toBe(false);
  });

  it("applique le même contrôle aux autres champs", () => {
    expect(forbiddenClaimsFor("alt").test("évite 8 400 €/an")).toBe(true);
    expect(forbiddenClaimsFor("metaDescription").test("audit à 490 €")).toBe(true);
    expect(forbiddenClaimsFor("keywordsPrimary").test("audit à 490 €")).toBe(true);
  });
});

describe("Grenoble : seulement sur sa propre fiche", () => {
  it("refuse Grenoble sans contexte ou hors fiche Grenoble", () => {
    expect(forbiddenClaimsFor("alt").test("Dirigeant devant Grenoble")).toBe(true);
    expect(
      forbiddenClaimsFor("alt", { slug: "tableau-de-bord", ville: "Lyon" }).test("Grenoble"),
    ).toBe(true);
    expect(FORBIDDEN_CLAIMS_HORS_GRENOBLE.test("Vue de Grenoble")).toBe(true);
  });

  it("accepte Grenoble quand le contexte est la fiche Grenoble (ville ou slug)", () => {
    expect(forbiddenClaimsFor("alt", { ville: "Grenoble" }).test("Vue de Grenoble")).toBe(false);
    expect(forbiddenClaimsFor("alt", { slug: "bureau-grenoble" }).test("Vue de Grenoble")).toBe(
      false,
    );
  });

  it.each([
    "bureau-pres-de-grenoble-voiron",
    "bureau-pres-de-grenoble",
    "atelier-autour-de-grenoble",
  ])("refuse Grenoble sur la fiche « %s »", (slug) => {
    expect(forbiddenClaimsFor("alt", { slug }).test("Vue de Grenoble")).toBe(true);
  });

  it("garde les autres interdits sur la fiche Grenoble", () => {
    expect(forbiddenClaimsFor("alt", { ville: "Grenoble" }).test("Audit à 490 € à Grenoble")).toBe(
      true,
    );
  });
});

describe("champ embeddedTextCaption", () => {
  it("applique le contrôle strict", () => {
    expect(forbiddenClaimsFor("embeddedTextCaption").test("8 400 €/an")).toBe(true);
  });
});
