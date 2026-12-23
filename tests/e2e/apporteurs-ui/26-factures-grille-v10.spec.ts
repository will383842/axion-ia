// Parcours 26 — « Factures et relevés » et « La grille » dans le nouveau design (DS-8, E-05b et E-05c).
// Demande un serveur lancé avec le V10 allumé pour l'apporteur semé (APPORTEUR_ESPACE_V10_PILOTES=<id>) et
// E2E_ESPACE_V10=1 ; sinon la spec se saute. Bac à sable seulement.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { apporteurMonde, monde, type ApporteurMonde } from "./outillage/campagne";
import { capturerEcran } from "./outillage/captures-v10";

const PREFIXE_E2E = "[e2e-26-factures-grille-v10]";
test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.skip(
  process.env["E2E_ESPACE_V10"] !== "1",
  "serveur sans le V10 allumé pour l'apporteur semé",
);

let ap: ApporteurMonde;
test.beforeAll(() => {
  monde("purger-challenges", { prefixe: PREFIXE_E2E });
  ap = apporteurMonde("cadre-v10");
});
const adresse = (suite = "") => `${ap.lien.replace(/\/$/, "")}${suite}`;
const debord = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const largeur of [390, 1280] as const) {
  test.describe(`@apporteur parcours 26 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 740 } });

    test(`26.${largeur}.a factures et relevés : cartes, téléchargement, sans débordement`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await page.goto(adresse("/factures"), { waitUntil: "domcontentloaded" });
      await expect(page.locator("main h1")).toHaveText("Factures et relevés", { timeout: 120_000 });
      expect(await debord(page)).toBeLessThanOrEqual(0);
      const liens = page.locator('main a[href*="/factures/"], main a[href*="/releves/"]');
      if ((await liens.count()) > 0) {
        const reponse = await page.request.get((await liens.first().getAttribute("href"))!);
        expect(reponse.status()).toBe(200);
        await capturerEcran(page, "factures", "rempli");
      } else {
        await expect(page.getByText("Aucune pièce pour l'instant")).toBeVisible();
        await capturerEcran(page, "factures", "vide");
      }
    });

    test(`26.${largeur}.b la grille : onglet actif, fiche à télécharger`, async ({ page }) => {
      await refuserCookies(page);
      await page.goto(adresse("/commissions"), { waitUntil: "domcontentloaded" });
      await expect(page.locator("main h1")).toHaveText("La grille", { timeout: 120_000 });
      await expect(
        page
          .getByRole("navigation", { name: "Dans cette rubrique" })
          .getByRole("link", { name: "Grille" }),
      ).toHaveAttribute("aria-current", "page");
      await expect(
        page.getByRole("link", { name: "Télécharger la fiche des commissions" }),
      ).toBeVisible();
      expect(await debord(page)).toBeLessThanOrEqual(0);
      await capturerEcran(page, "grille", "rempli");
    });
  });
}
