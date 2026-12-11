// Recette V10 — parcours 40 : console, fiche d'un apporteur (C-04 : 7 onglets). « Voir son espace » (vue
// administrateur, sans formulaire), « Renvoyer le lien de son espace » (on ouvre l'aperçu, on n'envoie pas),
// « Pourquoi ce montant ? ». Dossier d'essai uniquement. 390 et 1280 px.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { refuserCookies } from "./outillage/aides";
import type { ApporteurMonde } from "./outillage/campagne";
import { LARGEURS, controlerEcran, dossierEssai, urlAbsolue } from "./outillage/recette-v10";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.skip(
  process.env["E2E_RECETTE_V10"] !== "1",
  "recette V10 : serveur avec APPORTEUR_CONSOLE_V10_ENABLED=true et E2E_RECETTE_V10=1",
);

const CONSOLE = `/fr/${ADMIN_PREFIX}/apporteurs`;
let ap: ApporteurMonde;
test.beforeAll(() => {
  ap = dossierEssai();
});
test.beforeEach(async ({ page }) => {
  test.setTimeout(300_000);
  await refuserCookies(page);
  await loginAsAdmin(page);
});

const ONGLETS = [
  "dossier",
  "contrat",
  "activite",
  "echanges",
  "connexions",
  "reseau",
  "fin",
] as const;

for (const largeur of LARGEURS) {
  test.describe(`@apporteur parcours 40 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 844 } });

    for (const onglet of ONGLETS) {
      test(`40.${largeur}.${onglet} l'onglet « ${onglet} » : contrôles automatiques`, async ({
        page,
      }) => {
        await page.goto(urlAbsolue(`${CONSOLE}/${ap.id}?onglet=${onglet}`), {
          waitUntil: "domcontentloaded",
        });
        await controlerEcran(page, "console");
        await expect(page).toHaveURL(new RegExp(`onglet=${onglet}`));
      });
    }

    test(`40.${largeur}.espace « Voir son espace » montre l'espace sans formulaire`, async ({
      page,
    }) => {
      await page.goto(urlAbsolue(`${CONSOLE}/${ap.id}`), { waitUntil: "domcontentloaded" });
      const voir = page.getByRole("link", { name: /Voir son espace/ }).first();
      await expect(voir).toBeVisible();
      await voir.click();
      await expect(page.locator("main h1").first()).toBeVisible({ timeout: 120_000 });
      await expect(page.locator("main form")).toHaveCount(0);
    });

    test(`40.${largeur}.lien l'aperçu du lien renvoyé s'ouvre, rien n'est envoyé`, async ({
      page,
    }) => {
      await page.goto(urlAbsolue(`${CONSOLE}/${ap.id}?onglet=dossier`), {
        waitUntil: "domcontentloaded",
      });
      const renvoyer = page.getByText(/Renvoyer le lien de son espace/).first();
      await expect(renvoyer).toBeVisible();
      await renvoyer.click();
      // On NE confirme pas l'envoi (Mailpit doit rester vide pour ce dossier).
      await expect(page.getByRole("button", { name: /^Envoyer/ }).first()).toBeVisible();
    });
  });
}
