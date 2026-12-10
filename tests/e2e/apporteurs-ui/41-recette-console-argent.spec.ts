// Recette V10 — parcours 41 : console, Argent (C-06) : 5 onglets de commissions (À qualifier · À verser · Suspendues ·
// Versées · Autres), journal, relevés, comptes bancaires, DAS2. On ouvre « Marquer cette commission versée ? » sans la
// confirmer. 390 et 1280 px ; compte d'administration fictif.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { refuserCookies } from "./outillage/aides";
import { LARGEURS, controlerEcran, urlAbsolue } from "./outillage/recette-v10";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.skip(
  process.env["E2E_RECETTE_V10"] !== "1",
  "recette V10 : serveur avec APPORTEUR_CONSOLE_V10_ENABLED=true et E2E_RECETTE_V10=1",
);

const CONSOLE = `/fr/${ADMIN_PREFIX}/apporteurs`;
test.beforeEach(async ({ page }) => {
  test.setTimeout(300_000);
  await refuserCookies(page);
  await loginAsAdmin(page);
});

const PAGES = [
  "commissions",
  "commissions/journal",
  "releves",
  "changements-de-compte",
  "documents",
] as const;

for (const largeur of LARGEURS) {
  test.describe(`@apporteur parcours 41 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 844 } });

    for (const p of PAGES) {
      test(`41.${largeur}.${p.replace(/\W+/g, "-")} : contrôles automatiques`, async ({ page }) => {
        await page.goto(urlAbsolue(`${CONSOLE}/${p}`), { waitUntil: "domcontentloaded" });
        await controlerEcran(page, "console");
      });
    }

    test(`41.${largeur}.onglets les cinq onglets de commissions sont là, rien n'est perdu`, async ({
      page,
    }) => {
      await page.goto(urlAbsolue(`${CONSOLE}/commissions`), { waitUntil: "domcontentloaded" });
      for (const o of ["À qualifier", "À verser", "Suspendues", "Versées", "Autres"]) {
        await expect(page.getByRole("link", { name: new RegExp(o) }).first(), o).toBeVisible();
      }
    });

    test(`41.${largeur}.verse « Marquer cette commission versée ? » demande confirmation`, async ({
      page,
    }) => {
      await page.goto(urlAbsolue(`${CONSOLE}/commissions?onglet=a_verser`), {
        waitUntil: "domcontentloaded",
      });
      const marquer = page.getByRole("button", { name: /Marquer .* versée/ }).first();
      test.skip(
        !(await marquer.isVisible().catch(() => false)),
        "aucune commission à verser sur ce dossier d'essai : rien à confirmer",
      );
      await marquer.click();
      await expect(page.getByText(/Marquer cette commission versée \?/)).toBeVisible();
      // On ferme sans confirmer.
      await page.keyboard.press("Escape");
    });
  });
}
