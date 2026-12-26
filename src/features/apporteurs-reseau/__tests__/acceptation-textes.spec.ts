// Lot 5-E1 : acceptation exigée = les textes le disent ; éteint = textes inchangés. Montants INVENTÉS.
import { afterEach, describe, expect, it } from "vitest";

import { modeleAffiche, type RegleAffiche } from "../challenge-affiche";
import { texteIntegral } from "../fiches-rejoindre-textes";

const regle: RegleAffiche = {
  titre: "Essai",
  produit: "journee-ia",
  seuil: 3,
  primeHtCents: 12_300,
  debutLe: "2027-03-01",
  finLe: "2027-03-31",
  paiementJusquAu: "2027-05-15",
  affiche: null,
};

afterEach(() => {
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
});

describe("affiche", () => {
  it("sans demande : « Aucune inscription » comme avant", () => {
    expect(modeleAffiche(regle).rassurance.texte).toContain("Aucune inscription");
  });

  it("avec demande : l'accord avant le versement est écrit, pas « aucune inscription »", () => {
    const t = modeleAffiche({ ...regle, acceptationRequise: true }).rassurance.texte;
    expect(t).toContain("avant le versement");
    expect(t).not.toContain("Aucune inscription");
  });
});

describe("PDF remis aux candidats", () => {
  it("éteint : phrase d'origine", () => {
    expect(texteIntegral()).toContain("Il n'y a ni inscription ni classement");
  });

  it("allumé : la participation reste libre, l'accord est dit", () => {
    process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
    const t = texteIntegral();
    expect(t).toContain("vous l'acceptez avant le versement");
    expect(t).not.toContain("ni inscription");
  });
});
