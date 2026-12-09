// PERSONA 2 — Apporteur expérimenté, sur ordinateur. Dossier d'essai n° 2.
// Brouillon, reprise (le choix « Un homme » et les secteurs sont gardés), 5 secteurs, envoi.
import { expect, test } from "@playwright/test";

import { exigerDossier, exigerEcriture } from "./dossiers-essai";
import {
  attendrePagePrete,
  enregistrerBrouillon,
  ouvrirFormulaire,
  ouvrirMaPage,
  preparer,
  remplir,
  validerApercu,
} from "./ma-page";
import { textesSous18px, verifierSansDebordement, verifierVocabulaire } from "./regles";

const CINQ = [
  "Industrie et fabrication",
  "Transport et logistique",
  "Automobile et garages",
  "Énergie et environnement",
  "Conseil et services aux entreprises",
];

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "ordinateur", "Persona sur ordinateur seulement.");
});

test("l'espace s'ouvre sur ordinateur, sans défaut de charte", async ({ page }) => {
  const d = exigerDossier(2);
  await ouvrirMaPage(page, d.maPage);
  await verifierSansDebordement(page);
  await verifierVocabulaire(page);
  await expect(page.getByRole("link", { name: "Voir un exemple de page" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copier le texte" })).toBeVisible();
  expect.soft(await textesSous18px(page), "Textes sous 18 px").toEqual([]);
});

test("brouillon gardé, puis 5 secteurs et envoi", async ({ page }) => {
  test.setTimeout(420_000);
  exigerEcriture();
  const d = exigerDossier(2);
  await ouvrirMaPage(page, d.maPage);
  await ouvrirFormulaire(page);
  await remplir(page, {
    prenom: process.env["ESSAI_2_PRENOM"] ?? "Paul",
    genre: "collaborateur",
    lieu: "Bordeaux",
    afficherVille: true,
    secteurs: CINQ,
    accord: false,
  });
  await enregistrerBrouillon(page);
  // Reprise : rien n'est perdu (défaut ZE B1 « collaboratri » corrigé par #3413).
  await page.goto(d.maPage);
  await ouvrirFormulaire(page);
  await expect(page.locator('input[name="q_presenteeComme"][value="collaborateur"]')).toBeChecked();
  for (const s of CINQ) {
    await expect(page.locator(`input[name="q_secteurs_choix"][value="${s}"]`)).toBeChecked();
  }
  await page.locator('input[name="accord"]').check();
  await preparer(page);
  await expect(page.getByText(/Il manque quelques éléments/)).toHaveCount(0);
  await attendrePagePrete(page);
  await validerApercu(page);
});
