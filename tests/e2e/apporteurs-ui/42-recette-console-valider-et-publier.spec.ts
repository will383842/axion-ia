// Recette V10 — parcours 42 : console, « Valider et publier » (décision de Will du 10/12, 12 h 40 : l'apporteur ne
// valide plus, Will valide chaque page dans la console ; aucune publication sans ce clic). Le bouton ne doit PAS être
// masqué par le nouveau design. On vérifie sa présence ; on ne le clique jamais depuis la recette (publier est
// irréversible côté public). Page à valider fournie par E2E_URL_CONSOLE_PAGE_A_VALIDER (adresse de la console).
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
  test.describe(`@apporteur parcours 42 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 844 } });

    test(`42.${largeur}.a le bouton « Valider et publier » est visible et actif`, async ({
      page,
    }) => {
      const adresse = process.env["E2E_URL_CONSOLE_PAGE_A_VALIDER"];
      test.skip(
        !adresse,
        "aucune page à l'état « en cours de validation » fournie (E2E_URL_CONSOLE_PAGE_A_VALIDER=<chemin de la console>)",
      );
      await page.goto(urlAbsolue(adresse!), { waitUntil: "domcontentloaded" });
      await controlerEcran(page, "console");
      const bouton = page.getByRole("button", { name: "Valider et publier" });
      await expect(bouton).toBeVisible();
      await expect(bouton).toBeEnabled();
      // Cible tactile ≥ 44 px côté console.
      const h = (await bouton.boundingBox())?.height ?? 0;
      expect(h).toBeGreaterThanOrEqual(43.5);
    });

    test(`42.${largeur}.b la fiche de l'apporteur ne masque aucune page à valider`, async ({
      page,
    }) => {
      await page.goto(urlAbsolue(`${CONSOLE}/${ap.id}?onglet=reseau`), {
        waitUntil: "domcontentloaded",
      });
      await controlerEcran(page, "console");
    });
  });
}
