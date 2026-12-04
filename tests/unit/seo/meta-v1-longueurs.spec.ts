// Longueurs des titres et descriptions de l'accueil `/fr` et de la Journée IA `/fr/journee-ia`
// (vague V1 du chantier méta). Le prix est un jeton résolu par `remplacerJetons()`.

import { describe, expect, it } from "vitest";

import * as accueil from "@/app/[locale]/_accueil/contenu";
import * as journee from "@/app/[locale]/journee-ia/contenu";
import { remplacerJetons } from "@/content/journee-ia-commun";

const PAGES = [
  { nom: "accueil", titre: accueil.TITRE, description: accueil.DESCRIPTION_META },
  { nom: "journee-ia", titre: journee.TITRE, description: journee.DESCRIPTION_META },
];

describe.each(PAGES)("méta V1 · $nom", ({ titre, description }) => {
  it("le titre fait 60 caractères au plus et porte la marque", () => {
    expect(titre.length).toBeLessThanOrEqual(60);
    expect(titre).toContain("Axion-IA");
  });

  it("la description résolue fait 160 caractères au plus, sans jeton restant", () => {
    const resolue = remplacerJetons(description);
    expect(resolue).not.toContain("{{");
    expect(resolue.length).toBeLessThanOrEqual(160);
  });
});

it("les titres des deux pages sont différents", () => {
  expect(accueil.TITRE).not.toBe(journee.TITRE);
});
