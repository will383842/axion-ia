// Parcours 36 — « Déclarer cette entreprise » depuis « Trouver » ouvre VRAIMENT le formulaire (G1 de l'audit
// de l'espace). Le bouton est une action du serveur : avec JavaScript, Next change l'adresse sans recharger la
// page, et `:target` ne s'applique pas. On clique donc pour de bon, avec et sans JavaScript.
// Demande l'annuaire (simulé ou non) et le nouvel espace : serveur lancé avec APPORTEUR_ESPACE_V10_ENABLED=true,
// APPORTEUR_ANNUAIRE_ENABLED=true, CRM_ESPACE_URL / _KID / _SECRET, et E2E_ANNUAIRE=1 ; sinon la spec se saute.
// E2E_ANNUAIRE_MOT : un mot que l'annuaire connaît. Bac à sable seulement.
import { expect, test } from "@playwright/test";

import { refuserCookies } from "./outillage/aides";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { apporteurMonde, type ApporteurMonde } from "./outillage/campagne";

test.describe.configure({ mode: "default", timeout: 300_000 });
sauterSansBacASable();
test.skip(
  process.env["E2E_ANNUAIRE"] !== "1",
  "serveur sans annuaire ni nouvel espace pour l'apporteur semé",
);

const MOT = process.env["E2E_ANNUAIRE_MOT"] ?? "Menuiserie";
let ap: ApporteurMonde;
test.beforeAll(() => {
  ap = apporteurMonde("declarer-trouver", { version: "2.13" });
});

for (const largeur of [390, 1440] as const) {
  for (const avecScript of [true, false]) {
    test.describe(`@apporteur parcours 36 — ${largeur} px, JavaScript ${avecScript}`, () => {
      // Mouvement réduit : sans JavaScript, le défilement doux empêche Playwright de juger le bouton stable.
      test.use({
        viewport: { width: largeur, height: 900 },
        javaScriptEnabled: avecScript,
        contextOptions: { reducedMotion: "reduce" },
      });

      test(`36.${largeur}.${avecScript ? "js" : "sans-js"} le champ SIRET est visible après le clic`, async ({
        page,
      }) => {
        if (avecScript) await refuserCookies(page);
        const base = ap.lien.replace(/\/$/, "");
        await page.goto(`${base}/entreprises/trouver`, { waitUntil: "load" });
        await page.locator('input[name="texte"]').fill(MOT);
        await page.getByRole("button", { name: "Chercher" }).click();
        await page
          .getByRole("button", { name: /Déclarer cette entreprise/ })
          .first()
          .click();
        await expect(page).toHaveURL(/\/entreprises\?declarer=depuis/);

        const siret = page.locator('#declarer input[name="siret"]');
        await expect(siret).toBeVisible();
        await expect(siret).toHaveValue(/^\d{14}$/);
        await expect(siret).toBeInViewport();

        // « Fermer » ramène à la liste, feuille fermée.
        await page.locator("#declarer").getByRole("link", { name: "Fermer" }).click();
        await expect(page).toHaveURL(/\/entreprises$/);
        await expect(siret).toBeHidden();
      });
    });
  }
}
