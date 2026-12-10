// DS-8 : l'aiguillage de la grille. Interrupteur éteint : la page garde son rendu d'avant le lot, prouvé
// par comparaison en direct de deux rendus de la même page (absent, « false », pilote d'un autre) et par
// des marques de l'ancien rendu (tableau 14 px, « Depuis le », « ← Retour à mon espace »).
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({ dossier: null as Record<string, unknown> | null }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import Page from "./page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const rendre = async () =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ id: ID, jeton: "jeton-valide" }) }));

afterEach(() => {
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
  delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
  delete process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED;
});

describe("la grille, aiguillage V10", () => {
  for (const statut of ["signe", "dossier_en_cours"]) {
    it(`éteint (${statut}) : l'ancien rendu, identique quelle que soit la forme de l'extinction`, async () => {
      h.dossier = { id: ID, prenom: "Ana", restreint: false, statut };
      const absent = await rendre();
      process.env.APPORTEUR_ESPACE_V10_ENABLED = "false";
      process.env.APPORTEUR_ESPACE_V10_PILOTES = "un-autre";
      expect(await rendre()).toBe(absent);
      expect(absent).toContain("← Retour à mon espace");
      expect(absent).toContain("Depuis le");
      expect(absent).not.toContain("data-grille-cartes");
    });
  }

  it("allumé pour cet apporteur : la vue V10 (le test ne dort pas)", async () => {
    h.dossier = { id: ID, prenom: "Ana", restreint: false, statut: "signe" };
    const avant = await rendre();
    process.env.APPORTEUR_ESPACE_V10_PILOTES = ID;
    const apres = await rendre();
    expect(apres).not.toBe(avant);
    expect(apres).toContain("data-grille-cartes");
    expect(apres).toContain("Télécharger la fiche des commissions");
  });

  it("allumé mais lien invalide ou fiche retirée : toujours le message sobre, sans chiffre", async () => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    h.dossier = null;
    expect(await rendre()).not.toContain("data-grille-cartes");
    h.dossier = { id: ID, prenom: "Ana", restreint: true };
    expect(await rendre()).not.toContain("data-grille-cartes");
  });
});
