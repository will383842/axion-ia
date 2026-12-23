// Hub /fr/equipe à 390 px : aucun défilement horizontal, et la grille .om-g de la carte sur 2 colonnes.
// Aucune donnée semée : un semis dans ce fichier a fait échouer `console-publication` (même base) et la page
// du hub est mise en cache, donc ne montre pas une fiche semée après le démarrage. La carte n'est tracée qu'avec
// au moins une fiche publiée : sans elle (base de CI vide) il n'y a pas de grille à mesurer. La règle des
// 2 colonnes et la présence des cinq encarts sont verrouillées par les tests unitaires de la carte et de la feuille.
import { expect, test } from "@playwright/test";

test.describe("hub /fr/equipe à 390 px", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("pas de défilement horizontal, et .om-g sur 2 colonnes quand la carte est tracée", async ({
    page,
  }) => {
    const reponse = await page.goto("/fr/equipe", { waitUntil: "domcontentloaded" });
    expect(reponse?.status()).toBe(200);

    const largeur = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(largeur).toBeLessThanOrEqual(390);

    const grille = page.locator(".om-g").first();
    if ((await grille.count()) === 0) return;
    const colonnes = await grille.evaluate(
      (el) => getComputedStyle(el).gridTemplateColumns.split(" ").filter(Boolean).length,
    );
    expect(colonnes).toBe(2);
  });
});
