// PERSONA 5 — Coche « Afficher ma ville », enregistre, puis décoche et envoie (bloquant B1 de l'audit ZA).
// Dossier d'essai n° 5. Ville d'essai : ESSAI_5_VILLE (défaut Lyon) ; son slug : ESSAI_5_VILLE_SLUG (défaut lyon).
// 2e partie (après publication par l'administrateur) : ESSAI_5_SLUG fourni.
import { expect, test } from "@playwright/test";

import { exigerDossier, exigerEcriture } from "./dossiers-essai";
import {
  attendrePagePrete,
  enregistrerBrouillon,
  ouvrirMaPage,
  preparer,
  remplir,
  validerApercu,
} from "./ma-page";

const VILLE = process.env["ESSAI_5_VILLE"] ?? "Lyon";
const VILLE_SLUG = process.env["ESSAI_5_VILLE_SLUG"] ?? "lyon";

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "ordinateur", "Joué une fois.");
});

test("cochée puis décochée avant l'envoi", async ({ page }) => {
  test.setTimeout(420_000);
  exigerEcriture();
  const d = exigerDossier(5);
  await ouvrirMaPage(page, d.maPage);
  const base = {
    prenom: process.env["ESSAI_5_PRENOM"] ?? "Inès",
    genre: "collaboratrice" as const,
    lieu: VILLE,
    secteurs: ["Immobilier et agences", "Assurance et banque"],
  };
  await remplir(page, { ...base, afficherVille: true, accord: false });
  await enregistrerBrouillon(page);
  await page.goto(d.maPage);
  await expect(page.locator('input[name="afficherVille"]')).toBeChecked();
  await page.locator('input[name="afficherVille"]').uncheck();
  await page.locator('input[name="accord"]').check();
  await preparer(page);
  await attendrePagePrete(page);
  await page.getByRole("link", { name: "Voir l'aperçu de ma page" }).click();
  // L'aperçu montre le département, jamais la ville.
  await expect(page.locator("main")).not.toContainText(VILLE);
  await page.goBack();
  await validerApercu(page);
});

test("une fois publiée : ni l'adresse, ni la page, ni le JSON-LD ne portent la ville", async ({
  page,
}) => {
  const d = exigerDossier(5);
  test.skip(d.slug === null, "ESSAI_5_SLUG non fourni (page pas encore publiée).");
  expect(d.slug, "slug sans la ville").not.toContain(VILLE_SLUG);
  const r = await page.goto(`/fr/equipe/${d.slug}`);
  expect(r?.status()).toBe(200);
  await expect(page.locator("main")).not.toContainText(VILLE);
  const jsonld = (await page.locator('script[type="application/ld+json"]').allTextContents()).join(
    "\n",
  );
  expect(jsonld.toLowerCase()).not.toContain(VILLE_SLUG);
  expect(jsonld).not.toContain("PostalAddress");
  expect(jsonld).not.toContain("familyName");
});
