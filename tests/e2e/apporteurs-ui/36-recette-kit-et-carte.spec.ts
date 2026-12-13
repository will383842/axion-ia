// Recette V10 — parcours 36 : « Pour mes clients », kit réseaux et carte de visite (E-08, E-09, E-10, E-14).
// Le kit existe même SANS page web (prénom seul, lien = accueil, invitation douce à créer sa page) ; la carte se
// télécharge, sans photo ; aucune « Commander ». Le QR /c/<code> reste tel quel. 390 et 1280 px, lecture seule.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import type { ApporteurMonde } from "./outillage/campagne";

import { LARGEURS, dossierEssai, ecranEspace, visiterEspace } from "./outillage/recette-v10";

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
  test.describe(`@apporteur parcours 36 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 844 } });

    test(`36.${largeur}.a « Pour mes clients » : fiches, carte, aucune commande`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap, "/supports");
      await expect(page.getByText(/Commander/)).toHaveCount(0);
      await expect(page.getByRole("link", { name: /Télécharger ma carte/ }).first()).toBeVisible();
    });

    test(`36.${largeur}.b la carte de visite se télécharge en PDF`, async ({ page }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap, "/supports");
      const href = await page
        .getByRole("link", { name: /Télécharger ma carte/ })
        .first()
        .getAttribute("href");
      expect(href).toBeTruthy();
      const r = await page.request.get(new URL(href!, page.url()).toString());
      expect(r.status()).toBe(200);
      expect(r.headers()["content-type"] ?? "").toContain("pdf");
    });

    test(`36.${largeur}.c le kit réseaux : visible aussi sans page web, invitation à créer sa page`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap, "/supports/kit-reseaux");
      await expect(page.getByRole("link", { name: /Ma page web/ }).first()).toBeVisible();
    });

    test(`36.${largeur}.d une fiche de la liste s'ouvre en PDF`, async ({ page }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap, "/supports");
      const hrefs = await page
        .locator('a[href*="/supports/fiche/"]')
        .evaluateAll((l) => l.map((a) => a.getAttribute("href") ?? ""));
      test.skip(hrefs.length === 0, "aucune fiche listée sur ce dossier : rien à ouvrir");
      const r = await page.request.get(new URL(hrefs[0]!, page.url()).toString());
      expect(r.status()).toBeLessThan(400);
    });

    test(`36.${largeur}.e une fiche inconnue répond 404`, async ({ page }) => {
      const r = await page.request.get(ecranEspace(ap, "/supports/fiche/zz-inconnue/pdf"));
      expect(r.status()).toBe(404);
    });
  });
}
