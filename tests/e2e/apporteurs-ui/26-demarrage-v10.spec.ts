// Parcours 26 — « Bien démarrer » (DS-16, écran E-19). Demande un serveur lancé avec
// APPORTEUR_ESPACE_DEMARRAGE_ENABLED=true (la table de la migration DS-15 appliquée dans la base du bac à sable)
// et E2E_ESPACE_DEMARRAGE=1 ; sinon la spec se saute. Bac à sable seulement.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { apporteurMonde, monde, type ApporteurMonde } from "./outillage/campagne";
import { capturerEcran } from "./outillage/captures-v10";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.skip(
  process.env["E2E_ESPACE_DEMARRAGE"] !== "1",
  "serveur sans APPORTEUR_ESPACE_DEMARRAGE_ENABLED pour l'apporteur semé",
);

let ap: ApporteurMonde;
test.beforeAll(() => {
  monde("purger-challenges");
  ap = apporteurMonde("cadre-v10");
});
const adresse = (suite = "") => `${ap.lien.replace(/\/$/, "")}${suite}`;
const anneau = (page: import("@playwright/test").Page) => page.locator("[data-anneau]").first();

for (const largeur of [390, 1280] as const) {
  test.describe(`@apporteur parcours 26 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 740 } });

    test(`26.${largeur}.a l'écran s'ouvre : anneau, 9 étapes, sans débordement`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await page.goto(adresse("/demarrer"), { waitUntil: "domcontentloaded" });
      await expect(page.locator("main h1")).toHaveText("Bien démarrer", { timeout: 120_000 });
      await expect(page.locator("[data-etapes] > li")).toHaveCount(9);
      await expect(anneau(page)).toBeVisible();
      await expect(page.getByText("Déclarer ma première entreprise")).toBeVisible();
      const d = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(d).toBeLessThanOrEqual(0);
      await capturerEcran(page, "demarrer", "ouvert");
    });

    test(`26.${largeur}.b cocher « Fait » puis « Pas encore » : l'anneau suit, la case persiste`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await page.goto(adresse("/demarrer?ouvrir=carte"), { waitUntil: "domcontentloaded" });
      const avant = Number(await anneau(page).getAttribute("data-faites"));
      await page.locator("#et-carte").getByRole("button", { name: "Fait" }).click();
      await expect(page).toHaveURL(/\/demarrer\?ouvrir=carte#et-carte$/);
      await expect(anneau(page)).toHaveAttribute("data-faites", String(avant + 1));
      await page.reload();
      await expect(anneau(page)).toHaveAttribute("data-faites", String(avant + 1));
      await capturerEcran(page, "demarrer", "carte-faite");
      await page.locator("#et-carte").getByRole("button", { name: "Pas encore" }).click();
      await expect(anneau(page)).toHaveAttribute("data-faites", String(avant));
    });

    test(`26.${largeur}.c « Pas pour moi » retire l'étape du total ; Google Business : « Non » = Pas pour moi`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await page.goto(adresse("/demarrer?ouvrir=tiktok"), { waitUntil: "domcontentloaded" });
      const total = Number(await anneau(page).getAttribute("data-total"));
      await page.locator("#et-tiktok").getByRole("button", { name: "Pas pour moi" }).click();
      await expect(anneau(page)).toHaveAttribute("data-total", String(total - 1));
      await page.goto(adresse("/demarrer?ouvrir=google_business"), {
        waitUntil: "domcontentloaded",
      });
      await expect(
        page.getByText("Avez-vous une activité à votre nom qui reçoit des clients dans une zone ?"),
      ).toBeVisible();
      await capturerEcran(page, "demarrer", "question-google");
      await page.locator("#et-google_business").getByRole("button", { name: "Non" }).click();
      await expect(page.locator("#et-google_business")).toHaveAttribute(
        "data-etat",
        "pas_pour_moi",
      );
      // Remise à zéro de l'apporteur d'essai.
      for (const e of ["tiktok", "google_business"]) {
        await page.goto(adresse(`/demarrer?ouvrir=${e}`), { waitUntil: "domcontentloaded" });
        await page.locator(`#et-${e}`).getByRole("button", { name: "Pas encore" }).click();
      }
    });
  });
}

test("26.x lien faux : 404 neutre, aucune donnée", async ({ page }) => {
  const r = await page.goto(
    adresse("/demarrer").replace(/\/[^/]+\/demarrer$/, "/jeton-faux/demarrer"),
  );
  expect(r?.status()).toBe(404);
});
