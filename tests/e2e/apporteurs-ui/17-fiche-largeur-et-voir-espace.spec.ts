// Parcours 17 — la fiche d'un apporteur ne déborde pas de l'écran, et « Voir son espace » y est.
//
// Défaut corrigé : la carte « Identité et activité » (onglet « dossier ») s'élargissait avec une
// adresse e-mail très longue (+905 px à 320 px de large, +446 à 768 px) parce que ses lignes ne
// pouvaient ni rétrécir (`min-w-0`) ni couper une valeur sans espace. Et le lien « Voir son espace »
// n'était plus affiché sur la fiche depuis la refonte en onglets.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { refuserCookies } from "./outillage/aides";
import { apporteurMonde } from "./outillage/campagne";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();

// Adresse e-mail très longue, sans espace ni tiret (rien où couper).
const LONG = "a".repeat(90);

for (const largeur of [320, 768]) {
  test(`fiche apporteur à ${largeur} px : pas de défilement horizontal, e-mail très long`, async ({
    page,
  }) => {
    const a = apporteurMonde(LONG);
    await page.setViewportSize({ width: largeur, height: 900 });
    await refuserCookies(page);
    await loginAsAdmin(page);
    await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${a.id}?onglet=dossier`, {
      waitUntil: "domcontentloaded",
    });
    const carte = page.locator("section", { hasText: "Identité et activité" }).first();
    await expect(carte).toContainText(LONG, { timeout: 120_000 });
    await page.waitForLoadState("load");

    const mesure = await page.evaluate(() => ({
      defilement: document.documentElement.scrollWidth,
      fenetre: document.documentElement.clientWidth,
    }));
    expect(mesure.defilement, "largeur de la page").toBeLessThanOrEqual(mesure.fenetre);
    // La carte peut être remontée par l'hydratation : on la mesure en réessayant (boundingBox()
    // rend null le temps qu'elle est détachée), sans rien relâcher de la borne vérifiée.
    await expect
      .poll(
        async () => {
          const boite = await carte.boundingBox();
          return boite ? boite.x + boite.width : null;
        },
        { message: "la carte reste dans l'écran", timeout: 15_000 },
      )
      .toBeLessThanOrEqual(mesure.fenetre + 1);
  });
}

test("fiche apporteur : « Voir son espace » est affiché et mène à la route console", async ({
  page,
}) => {
  const a = apporteurMonde("voirespace");
  await refuserCookies(page);
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${a.id}`, { waitUntil: "domcontentloaded" });
  const lien = page.getByRole("link", { name: "Voir son espace" });
  await expect(lien).toBeVisible({ timeout: 120_000 });
  await expect(lien).toHaveAttribute("href", `/fr/${ADMIN_PREFIX}/apporteurs/${a.id}/espace`);
});
