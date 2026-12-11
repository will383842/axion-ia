// Recette V10 — parcours 39 : console des apporteurs, liste (C-01, C-04). Barre de section, tuiles « À traiter »,
// onglets, recherche, « Nouvel apporteur » (on ouvre, on n'enregistre rien). Compte d'administration FICTIF.
// 390 et 1280 px ; textes lus dans « main » ; taille de texte ≥ 15 px.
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

for (const largeur of LARGEURS) {
  test.describe(`@apporteur parcours 39 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 844 } });

    test(`39.${largeur}.a la liste : barre de section, tuiles, contrôles automatiques`, async ({
      page,
    }) => {
      await page.goto(urlAbsolue(CONSOLE), { waitUntil: "domcontentloaded" });
      await controlerEcran(page, "console");
      await expect(page.getByRole("heading", { level: 1, name: "Apporteurs" })).toBeVisible();
      await expect(page.getByRole("navigation", { name: /Pages de la section/ })).toBeVisible();
    });

    test(`39.${largeur}.b chaque onglet de la liste se rejoue`, async ({ page }) => {
      for (const cle of ["actifs", "a_verifier", "en_cours", "retires", "fermes"]) {
        await page.goto(urlAbsolue(`${CONSOLE}?onglet=${cle}`), { waitUntil: "domcontentloaded" });
        await controlerEcran(page, "console");
      }
    });

    test(`39.${largeur}.c la recherche trouve le dossier d'essai`, async ({ page }) => {
      await page.goto(urlAbsolue(`${CONSOLE}?q=Apporteur%20Fictif`), {
        waitUntil: "domcontentloaded",
      });
      await controlerEcran(page, "console");
      await expect(page.locator(`a[href*="/apporteurs/${ap.id}"]`).first()).toBeVisible();
    });

    test(`39.${largeur}.d « Nouvel apporteur » s'ouvre sans rien créer`, async ({ page }) => {
      await page.goto(urlAbsolue(CONSOLE), { waitUntil: "domcontentloaded" });
      const nouveau = page
        .getByRole("link", { name: /Nouvel apporteur/ })
        .or(page.getByRole("button", { name: /Nouvel apporteur/ }))
        .first();
      await expect(nouveau).toBeVisible();
      await nouveau.click();
      await expect(page.locator("main")).toBeVisible();
    });
  });
}
