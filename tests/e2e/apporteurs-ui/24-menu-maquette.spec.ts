// Parcours 24 — le menu de la maquette et « Pour moi » (DS-14, écrans E-01 et E-18). Demande un serveur lancé avec
// APPORTEUR_ESPACE_V10_ENABLED=true et APPORTEUR_POUR_MOI_ENABLED=true, et E2E_MENU_MAQUETTE=1 ; sinon la spec se
// saute. Bac à sable seulement, données fictives. À 320, 360, 390, 412 et 1280 px : aucun débordement horizontal,
// libellés de la barre du bas sans chevauchement, cinq entrées, « Pour moi » mène à « Ma page web ».
import { expect, test, type Page } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { apporteurMonde, monde, type ApporteurMonde } from "./outillage/campagne";
import { capturerEcran } from "./outillage/captures-v10";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.skip(process.env["E2E_MENU_MAQUETTE"] !== "1", "serveur sans le menu de la maquette allumé");

let ap: ApporteurMonde;
test.beforeAll(() => {
  monde("purger-challenges");
  ap = apporteurMonde("menu-maquette");
});
const adresse = (suite = "") => `${ap.lien.replace(/\/$/, "")}${suite}`;

async function sansDebordement(page: Page) {
  const d = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(d, "défilement horizontal").toBeLessThanOrEqual(0);
}

for (const largeur of [320, 360, 390, 412, 1280] as const) {
  test.describe(`@apporteur parcours 24 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 900 ? 900 : 740 } });

    test(`24.${largeur}.a Pour moi : tuiles, menu, barre du bas`, async ({ page }) => {
      await refuserCookies(page);
      await page.goto(adresse("/pour-moi"), { waitUntil: "domcontentloaded" });
      await expect(page.locator("main h1")).toHaveText("Pour moi", { timeout: 120_000 });
      await sansDebordement(page);
      await expect(page.getByText("Ma page web").first()).toBeVisible();
      if (largeur >= 900) {
        await expect(page.getByText("Mes ressources")).toBeVisible();
        await capturerEcran(page, "pour-moi", "a-remplir");
      } else {
        const boites = await page.locator("nav.fixed > a").evaluateAll((els) =>
          els.map((e) => {
            const r = e.getBoundingClientRect();
            const t = e.querySelector("span:last-child")!;
            return { g: r.left, d: r.right, ok: t.scrollWidth <= t.clientWidth + 1 };
          }),
        );
        expect(boites).toHaveLength(5);
        boites.forEach((b, i) => {
          expect(b.ok).toBe(true);
          if (i > 0) expect(b.g).toBeGreaterThanOrEqual(boites[i - 1]!.d - 0.5);
        });
      }
    });
  });
}

test("24.b « Pour moi » mène à « Ma page web » (adresse inchangée)", async ({ page }) => {
  await refuserCookies(page);
  await page.goto(adresse("/pour-moi"), { waitUntil: "domcontentloaded" });
  await page.getByRole("link", { name: "Ouvrir ma page web" }).click();
  await expect(page).toHaveURL(/\/ma-page$/);
});
