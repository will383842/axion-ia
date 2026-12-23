import { describe, expect, it } from "vitest";

import {
  contientMontant,
  ficheSansPrix,
  retirerPrix,
  visuelsSansPrix,
} from "../retirer-prix-affiches";

// Phrases relevées en production sur /fr/galerie/<slug> le 2026-12-02.
const CAS: Array<[string, string]> = [
  [
    "Évaluez la maturité IA de votre entreprise : analyse processus et ROI chiffré. Consultez notre offre à 490",
    "Évaluez la maturité IA de votre entreprise : analyse processus et ROI chiffré. Consultez notre offre",
  ],
  [
    "Diagnostic complet des processus métier et feuille de route personnalisée. Axion-IA accompagne les PME avec un audit structuré à 490 €.",
    "Diagnostic complet des processus métier et feuille de route personnalisée. Axion-IA accompagne les PME avec un audit structuré.",
  ],
  [
    "Conçue pour les dirigeants de PME/ETI avant tout investissement. Tarif d'entrée à 490 € pour les PME.",
    "Conçue pour les dirigeants de PME/ETI avant tout investissement.",
  ],
  [
    "Une feuille de route et une estimation chiffrée du retour sur investissement, à partir de 490 €.",
    "Une feuille de route et une estimation chiffrée du retour sur investissement.",
  ],
  [
    "Un audit IA à 490 € en une journée pour réduire vos coûts. Prenez rendez-vous avec Axion-IA.",
    "Un audit IA en une journée pour réduire vos coûts. Prenez rendez-vous avec Axion-IA.",
  ],
  [
    "Réduction des coûts, gain de temps et maximisation des résultats métier, avec un audit d'entrée à 490 €.",
    "Réduction des coûts, gain de temps et maximisation des résultats métier, avec un audit d'entrée.",
  ],
  [
    "Logo officiel d'Axion-IA.com, cabinet conseil IA B2B France. Formations, audits à 490 €, implémentations IA pour PME et ETI.",
    "Logo officiel d'Axion-IA.com, cabinet conseil IA B2B France. Formations, audits, implémentations IA pour PME et ETI.",
  ],
  [
    "Formations, audits 490 €, implémentations IA en France.",
    "Formations, audits, implémentations IA en France.",
  ],
  [
    "Axion-IA propose un audit IA à 490 € accessible à toutes les tailles d'organisation.",
    "Axion-IA propose un audit IA accessible à toutes les tailles d'organisation.",
  ],
  ["Audit IA — dès 490 € HT", "Audit IA"],
  ["Audit à 490 €", "Audit"],
  ["L'audit est à 490 €. Réservez un créneau.", "Réservez un créneau."],
  ["La viande jetée passe de 300 € à 47 €. Réassort par IA.", "Réassort par IA."],
  ["dès 490 €", ""],
  ["Journée IA (1 490 € HT) sur site.", "Journée IA sur site."],
];

describe("retirerPrix", () => {
  it.each(CAS)("%s", (avant, apres) => {
    expect(retirerPrix(avant)).toBe(apres);
    expect(contientMontant(retirerPrix(avant))).toBe(false);
  });

  it("rend à l'identique un texte sans montant", () => {
    const texte = "Logo 500px, 45 % de gain, 1 200 × 630  px en 2026.";
    expect(retirerPrix(texte)).toBe(texte);
  });
});

describe("ficheSansPrix et visuelsSansPrix", () => {
  const visuel = {
    keywordsPrimary: "audit IA 490€",
    keywordsSecondary: ["audit IA 490 euros", "formation IA PME"],
  };

  it("nettoie la fiche, replie sur le titre, filtre les mots-clés sans muter la source", () => {
    const fiche = {
      title: "Bannière Audit IA",
      alt: "dès 490 €",
      caption: null,
      embeddedText: "490 € HT",
      slug: "audit-ia",
      image: visuel,
    };
    const propre = ficheSansPrix(fiche);
    expect(propre).toMatchObject({
      alt: "Bannière Audit IA",
      caption: null,
      embeddedText: null,
      slug: "audit-ia",
      image: { keywordsPrimary: null, keywordsSecondary: ["formation IA PME"] },
    });
    expect(fiche.alt).toBe("dès 490 €");
  });

  it("nettoie les traductions d'une liste de visuels", () => {
    const [v] = visuelsSansPrix([{ translations: [{ title: "Audit à 490 €", alt: "Audit" }] }]);
    expect(v?.translations[0]).toEqual({ title: "Audit", alt: "Audit" });
  });
});
