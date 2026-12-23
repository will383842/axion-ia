// Longueurs des titres et descriptions de l'accueil `/fr` et de la Journée IA `/fr/journee-ia`
// (vague V1 du chantier méta). Le prix est un jeton résolu par `remplacerJetons()`.

import { describe, expect, it } from "vitest";

import * as accueil from "@/app/[locale]/_accueil/contenu";
import * as journee from "@/app/[locale]/journee-ia/contenu";
import { remplacerJetons } from "@/content/journee-ia-commun";
import { META_DESCRIPTION_MAX } from "@/lib/seo";

const PAGES = [
  {
    nom: "accueil",
    titre: accueil.TITRE,
    description: accueil.DESCRIPTION_META,
    visibles: [accueil.CONTENU.heros.sousTitre],
  },
  {
    nom: "journee-ia",
    titre: journee.TITRE,
    description: journee.DESCRIPTION_META,
    visibles: [journee.CONTENU.accroche.titre, journee.CONTENU.accroche.phrase],
  },
];

describe.each(PAGES)("méta V1 · $nom", ({ nom, titre, description, visibles }) => {
  it("le titre fait 60 caractères au plus et porte la marque", () => {
    expect(titre.length).toBeLessThanOrEqual(60);
    expect(titre).toContain("Axion-IA");
  });

  it("le titre fait 45 caractères au moins", () => {
    expect(titre.length).toBeGreaterThanOrEqual(45);
  });

  it("la description porte le jeton {{PRIX}} et aucun prix ni durée en dur", () => {
    expect(description).toContain("{{PRIX}}");
    expect(description).not.toMatch(/1\s?490/);
    // La durée « 10 jours » n'est jamais écrite en dur : la Journée IA la tire de
    // DELAI_RAPPORT_JOURS_OUVRES (valeur résolue = 10), l'accueil ne la cite pas.
    if (nom === "accueil") expect(description).not.toMatch(/10 jours/);
  });

  it("aucune formule interdite dans le titre, la description et le premier écran", () => {
    const tout = [titre, description, ...visibles].join("\n");
    for (const interdit of [
      "Grenoble",
      "freelance",
      "générée par IA",
      "Aucun gain garanti",
      "appel de cadrage",
      "son équipe",
    ]) {
      expect(tout).not.toContain(interdit);
    }
  });

  it("la description résolue fait META_DESCRIPTION_MAX caractères au plus, sans jeton restant", () => {
    const resolue = remplacerJetons(description);
    expect(resolue).not.toContain("{{");
    expect(resolue.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
  });
});

it("les titres des deux pages sont différents", () => {
  expect(accueil.TITRE).not.toBe(journee.TITRE);
});

it("le titre de l'accueil est figé", () => {
  // Décision de Will du 08/12/2026 (PR #3340) : titre plus concret.
  expect(accueil.TITRE).toBe("Axion-IA.com\u202f: l’IA concrète pour votre entreprise");
});
