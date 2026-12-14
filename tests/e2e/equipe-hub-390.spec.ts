// Hub /fr/equipe à 390 px : aucun défilement horizontal, et la grille .om-g de la carte sur 2 colonnes.
// Aucune donnée, aucune base : page publique lue comme un visiteur. Pré-requis : `E2E_BASE_URL` posé.
import { expect, test } from "@playwright/test";

test.describe("hub /fr/equipe à 390 px", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("pas de défilement horizontal et .om-g sur 2 colonnes", async ({ page }) => {
    const reponse = await page.goto("/fr/equipe", { waitUntil: "domcontentloaded" });
    expect(reponse?.status()).toBe(200);

    const largeur = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(largeur).toBeLessThanOrEqual(390);

    const grille = page.locator(".om-g").first();
    await grille.waitFor({ state: "attached" });
    const colonnes = await grille.evaluate(
      (el) => getComputedStyle(el).gridTemplateColumns.split(" ").filter(Boolean).length,
    );
    expect(colonnes).toBe(2);
  });
});
