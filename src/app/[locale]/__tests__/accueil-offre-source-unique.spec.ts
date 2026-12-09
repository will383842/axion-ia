// L'accueil lit l'offre dans `src/content/offre.ts` : le rendu reste EXACTEMENT celui d'avant.
// Voir `src/content/__tests__/offre-source-unique.spec.ts` pour la source et le balayage.

import { describe, it, expect } from "vitest";

import { CONTENU } from "@/app/[locale]/_accueil/contenu";

const EFFECTIF_CIBLE_ATTENDU = "de 2 à 250 salariés";

describe("accueil — textes branchés sur la source unique de l'offre", () => {
  it("les deux réassurances du rendez-vous gratuit", () => {
    const attendu =
      "Diagnostic IA · 45 minutes · gratuit et facultatif · en visio ou par téléphone · sans engagement";
    expect(CONTENU.heros.reassurance).toBe(attendu);
    expect(CONTENU.rendezVous.reassurance).toBe(attendu);
  });

  it("la cible « de 2 à 250 salariés »", () => {
    expect(CONTENU.publics.journeeIa).toContain(EFFECTIF_CIBLE_ATTENDU);
  });
});
