// PERSONA 4 — Apporteur qui refuse, puis change d'avis. Dossier d'essai n° 4 (jamais rempli avant).
import { expect, test } from "@playwright/test";

import { exigerDossier, exigerEcriture } from "./dossiers-essai";
import { ouvrirMaPage } from "./ma-page";
import { verifierVocabulaire } from "./regles";

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "mobile", "Persona sur téléphone.");
});

test("le message de motivation précède le refus", async ({ page }) => {
  const d = exigerDossier(4);
  await ouvrirMaPage(page, d.maPage);
  await expect(page.getByText(/Une page à votre prénom vous rend plus visible/)).toBeVisible();
  await page.getByRole("link", { name: "Je ne souhaite pas de page" }).click();
  await expect(page).toHaveURL(/refus=1/);
  await expect(page.getByRole("button", { name: "Je ne souhaite pas de page" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Revenir" })).toBeVisible();
  await verifierVocabulaire(page);
});

test("refus confirmé, puis « Finalement, je souhaite créer ma page »", async ({ page }) => {
  exigerEcriture();
  const d = exigerDossier(4);
  await page.goto(`${d.maPage}?refus=1`);
  await page.getByRole("button", { name: "Je ne souhaite pas de page" }).click();
  await expect(page.getByText(/Vous avez indiqué ne pas souhaiter de page le/)).toBeVisible();
  await expect(page.getByText("Nous ne vous en reparlerons pas.")).toBeVisible();
  await page.getByRole("button", { name: "Finalement, je souhaite créer ma page" }).click();
  await expect(page.getByRole("button", { name: "Préparer ma page" })).toBeVisible();
});
