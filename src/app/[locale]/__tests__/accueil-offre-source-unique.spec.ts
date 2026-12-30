// L'accueil lit l'offre dans `src/content/offre.ts` : le rendu reste EXACTEMENT celui d'avant.
// Voir `src/content/__tests__/offre-source-unique.spec.ts` pour la source et le balayage.

import { describe, it, expect } from "vitest";

import { CIBLE_PUBLIQUE } from "@/content/journee-ia-commun";
import { MICRO_TEXTE_RDV } from "@/content/offre";
import { CONTENU } from "@/app/[locale]/_accueil/contenu";

describe("accueil — textes branchés sur la source unique de l'offre", () => {
  it("les deux réassurances du rendez-vous gratuit", () => {
    const attendu =
      "Un échange gratuit et facultatif · en visio ou par téléphone · sans engagement";
    expect(CONTENU.heros.reassurance).toBe(attendu);
    expect(CONTENU.rendezVous.reassurance).toBe(attendu);
    expect(MICRO_TEXTE_RDV).not.toMatch(/Diagnostic IA/);
  });

  it("la cible publique, sans borne d'effectif", () => {
    expect(CONTENU.pmeTpe.chapeau).toBe(
      `Axion-IA.com aide les ${CIBLE_PUBLIQUE} à commencer avec l’IA\u202f: une journée sur place pour prendre la vue d’ensemble de l’entreprise, repérer ses plus gros gains (chiffrés dans le rapport) et former les équipes, puis la mise en place.`,
    );
  });
});
