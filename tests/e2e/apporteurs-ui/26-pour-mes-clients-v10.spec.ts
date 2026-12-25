// Parcours 26 — « Pour mes clients », fiches et carte de visite, nouveau design (DS-11, écrans E-08 à E-10).
// Demande un serveur lancé avec APPORTEUR_ESPACE_V10_ENABLED=true, APPORTEUR_SUPPORTS_FICHES_ENABLED=true et
// APPORTEUR_CARTE_VISITE_ENABLED=true, et E2E_POUR_MES_CLIENTS_V10=1 ; sinon la spec se saute. Bac à sable
// seulement, données fictives. À 390 et 1280 px : aucun débordement horizontal, fiche Journée IA en tête avec
// « Imprimer » vers le PDF existant, aucun mot « Commander », carte sans photo, recto/verso côte à côte dès 768 px,
// « Télécharger ma carte » servi en PDF. Captures 390 et 1280 : rempli, recherche sans résultat, carte.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { apporteurMonde, monde, type ApporteurMonde } from "./outillage/campagne";
import { capturerEcran } from "./outillage/captures-v10";

const PREFIXE_E2E = "[e2e-26-pour-mes-clients-v10]";
test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.skip(
  process.env["E2E_POUR_MES_CLIENTS_V10"] !== "1",
  "serveur sans le V10, les fiches et la carte allumés",
);

let ap: ApporteurMonde;
test.beforeAll(() => {
  monde("purger-challenges", { prefixe: PREFIXE_E2E });
  ap = apporteurMonde("pour-mes-clients-v10");
});

const adresse = (suite = "") => `${ap.lien.replace(/\/$/, "")}/supports${suite}`;

for (const largeur of [390, 1280] as const) {
  test.describe(`@apporteur parcours 26 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 780 } });

    test(`26.${largeur}.a la fiche Journée IA en tête, « Imprimer » ouvre le PDF`, async ({
      page,
      request,
    }) => {
      await refuserCookies(page);
      await page.goto(adresse(), { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: /Pour mes/ }).first()).toBeVisible({
        timeout: 120_000,
      });
      const vedette = page.locator("[data-fiche-vedette]");
      await expect(vedette).toBeVisible();
      await expect(vedette.getByText("Ouverture du PDF pour impression")).toBeVisible();
      const lien = vedette.getByRole("link", { name: "Imprimer" });
      const href = await lien.getAttribute("href");
      expect(href).toMatch(/\/supports\/fiche\/journee-ia\/pdf$/);
      const reponse = await request.get(new URL(href!, page.url()).toString());
      expect(reponse.status()).toBe(200);
      expect(reponse.headers()["content-type"]).toContain("application/pdf");
      await expect(page.getByText(/command/i)).toHaveCount(0);
      const debord = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(debord, "défilement horizontal").toBeLessThanOrEqual(0);
      await capturerEcran(page, "pour-mes-clients", "rempli");
    });

    test(`26.${largeur}.b recherche sans résultat`, async ({ page }) => {
      await refuserCookies(page);
      await page.goto(adresse("?q=zzzzzz"), { waitUntil: "domcontentloaded" });
      await expect(page.locator("[data-aucun-resultat]")).toBeVisible({ timeout: 120_000 });
      await capturerEcran(page, "pour-mes-clients", "sans-resultat");
    });

    test(`26.${largeur}.c la carte : sans photo, recto et verso, téléchargement`, async ({
      page,
      request,
    }) => {
      await refuserCookies(page);
      await page.goto(adresse("#ma-carte"), { waitUntil: "domcontentloaded" });
      const zone = page.locator("[data-apercu-carte]");
      await expect(zone).toBeVisible({ timeout: 120_000 });
      const [recto, verso] = await Promise.all([
        page.locator('[data-carte="recto"]').boundingBox(),
        page.locator('[data-carte="verso"]').boundingBox(),
      ]);
      if (largeur >= 768) expect(Math.abs(recto!.y - verso!.y)).toBeLessThan(2);
      else expect(verso!.y).toBeGreaterThan(recto!.y + recto!.height - 1);
      const images = await page
        .locator("#ma-carte img")
        .evaluateAll((l) => l.map((i) => i.getAttribute("src") ?? ""));
      for (const src of images) expect(src).toMatch(/^data:image\/svg\+xml/);
      const href = await page.locator('[data-telechargement="complet"]').getAttribute("href");
      const reponse = await request.get(new URL(href!, page.url()).toString());
      expect(reponse.status()).toBe(200);
      expect(reponse.headers()["content-type"]).toContain("application/pdf");
      await capturerEcran(page, "pour-mes-clients", "carte");
    });
  });
}
