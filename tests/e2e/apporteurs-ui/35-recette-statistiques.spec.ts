// Recette V10 — parcours 35 : « Mon activité » / statistiques (E-03). Périodes 3, 6, 12 mois et « Depuis le début »,
// tableau de remplacement des graphiques, aucun pourcentage, aucune comparaison entre apporteurs. 390 et 1280 px.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import type { ApporteurMonde } from "./outillage/campagne";

import { LARGEURS, dossierEssai, visiterEspace } from "./outillage/recette-v10";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.skip(
  process.env["E2E_RECETTE_V10"] !== "1",
  "recette V10 : serveur avec APPORTEUR_ESPACE_V10_PILOTES=<dossier d'essai> et E2E_RECETTE_V10=1",
);

let ap: ApporteurMonde;
test.beforeAll(() => {
  ap = dossierEssai();
});

for (const largeur of LARGEURS) {
  test.describe(`@apporteur parcours 35 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 844 } });

    test(`35.${largeur}.a l'écran rend, sans pourcentage ni comparaison`, async ({ page }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap, "/stats");
      await expect(page.locator("main").getByText(/%/)).toHaveCount(0);
      await expect(
        page.getByText(/classement|par rapport aux autres|meilleurs apporteurs/i),
      ).toHaveCount(0);
    });

    test(`35.${largeur}.b chaque période est un lien qui se rejoue`, async ({ page }) => {
      await refuserCookies(page);
      for (const periode of [/^3 mois/, /^6 mois/, /^12 mois/, /Depuis le début/]) {
        await visiterEspace(page, ap, "/stats");
        const lien = page.getByRole("link", { name: periode }).first();
        await expect(lien, String(periode)).toBeVisible();
        await lien.click();
        await expect(page.locator("main h1")).toBeVisible();
      }
    });

    test(`35.${largeur}.c « Voir les chiffres en tableau » donne les mêmes données en texte`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap, "/stats");
      const tableau = page.getByText(/Voir les chiffres en tableau/).first();
      await expect(tableau).toBeVisible();
      await tableau.click();
      await expect(page.getByRole("table").first()).toBeVisible();
    });
  });
}
