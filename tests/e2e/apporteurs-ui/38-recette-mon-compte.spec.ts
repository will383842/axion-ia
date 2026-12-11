// Recette V10 — parcours 38 : « Mon compte » (E-15). Contrat, avenants, pièces, compte bancaire, photo, page web,
// « Couper les animations », « Se déconnecter » (la confirmation s'ouvre ; on NE confirme PAS : cela couperait les
// liens du dossier d'essai). IBAN fictif seulement. 390 et 1280 px, lecture seule.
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
  test.describe(`@apporteur parcours 38 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 844 } });

    test(`38.${largeur}.a les cartes de Mon compte sont là`, async ({ page }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap, "/documents");
      await expect(page.locator("main h1")).toContainText("Mon compte");
      for (const carte of [
        /Mon contrat/,
        /Mon compte bancaire/,
        /Ma photo/,
        /Ma page web/,
        /Couper les animations/,
      ]) {
        await expect(page.getByText(carte).first(), String(carte)).toBeVisible();
      }
    });

    test(`38.${largeur}.b « Se déconnecter » demande confirmation et ne coupe rien sans elle`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap, "/documents");
      const sortir = page
        .locator("summary, button, a")
        .filter({ hasText: /Se déconnecter/ })
        .first();
      await sortir.click();
      await expect(page.getByText("Se déconnecter ?").first()).toBeVisible();
      await expect(page.getByText("Tous vos liens d'accès seront coupés.").first()).toBeVisible();
      // On ne clique pas « Me déconnecter » : le dossier d'essai garde son lien.
      await visiterEspace(page, ap, "/documents");
    });

    test(`38.${largeur}.c le compte bancaire s'affiche masqué`, async ({ page }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap, "/documents");
      await expect(page.getByText(/FR76\s?3000\s?6000\s?0112\s?3456\s?7890\s?189/)).toHaveCount(0);
    });
  });
}
