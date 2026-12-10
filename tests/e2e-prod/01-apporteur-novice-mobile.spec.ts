// PERSONA 1 — Apporteur novice, sur téléphone. Dossier d'essai n° 1.
// Lecture : l'écran s'ouvre, noindex, lisible (18 px), sans défilement horizontal.
// Écriture (E2E_PROD_ECRITURE=1) : remplit tout, photo, accord, « Préparer ma page », aperçu, « C'est bon pour moi ».
import { expect, test } from "@playwright/test";

import { exigerDossier, exigerEcriture } from "./dossiers-essai";
import {
  attendrePagePrete,
  ouvrirFormulaire,
  ouvrirMaPage,
  preparer,
  remplir,
  validerApercu,
} from "./ma-page";
import { textesSous18px, verifierSansDebordement, verifierVocabulaire } from "./regles";

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "mobile", "Persona sur téléphone seulement.");
});

test("l'espace « Ma page » s'ouvre, lisible sur téléphone", async ({ page }) => {
  const d = exigerDossier(1);
  await ouvrirMaPage(page, d.maPage);
  await verifierSansDebordement(page);
  await verifierVocabulaire(page);
  await expect(page.getByText("Choisir ou prendre une photo")).toBeVisible();
  await expect(page.getByText("Une femme", { exact: true })).toBeVisible();
  await expect(page.getByText("Un homme", { exact: true })).toBeVisible();
  expect.soft(await textesSous18px(page), "Textes sous 18 px").toEqual([]);
  await page.screenshot({
    path: "test-results-prod/captures/p1-ma-page-mobile.png",
    fullPage: true,
  });
});

test("parcours complet jusqu'à l'envoi pour relecture", async ({ page }) => {
  test.setTimeout(420_000);
  exigerEcriture();
  const d = exigerDossier(1);
  await ouvrirMaPage(page, d.maPage);
  await ouvrirFormulaire(page);
  await remplir(page, {
    prenom: process.env["ESSAI_1_PRENOM"] ?? "Camille",
    genre: "collaboratrice",
    lieu: "Lyon",
    afficherVille: true,
    secteurs: ["Bâtiment et travaux publics", "Commerce de gros et négoce"],
  });
  await preparer(page);
  await expect(page.getByText(/Il manque quelques éléments/)).toHaveCount(0);
  await attendrePagePrete(page);
  await validerApercu(page);
  await verifierSansDebordement(page);
  await page.screenshot({ path: "test-results-prod/captures/p1-envoye.png", fullPage: true });
});
