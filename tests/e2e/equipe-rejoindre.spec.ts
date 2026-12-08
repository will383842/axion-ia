// PAGE « REJOINDRE L'ÉQUIPE » (F3) — parcours navigateur, interrupteur ÉTEINT (état de livraison).
//
// ⚠️ La route est en ISR (`revalidate = 3600`) : une bascule de `equipe.page_rejoindre` n'est visible
// qu'après revalidation (au plus 1 h). Un test E2E ne peut donc pas allumer l'interrupteur puis lire
// la page sans appeler la revalidation interne. Les états « allumé » (carte vide, régions présentes,
// boutons, JSON-LD) sont verrouillés par les tests unitaires `page-rejoindre.spec.tsx` et
// `page-rejoindre-interrupteur.spec.tsx` ; ce fichier garde ce qui reste vrai quel que soit l'état :
// page servie, indexable, un seul H1, bouton de candidature présent, pas de débordement.
import { expect, test } from "@playwright/test";

const URL_PAGE = "/fr/devenir-commercial-ia";

test.describe("/fr/devenir-commercial-ia", () => {
  test("répond 200, indexable, un seul H1", async ({ page }) => {
    const res = await page.goto(URL_PAGE, { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    const robots = await page.locator('meta[name="robots"]').getAttribute("content");
    expect(robots ?? "").not.toMatch(/noindex/);
  });

  test("un lien de réservation d'échange est présent", async ({ page }) => {
    await page.goto(URL_PAGE, { waitUntil: "domcontentloaded" });
    await expect(page.locator('a[href*="/appel/apporteur"]').first()).toBeVisible();
  });

  for (const largeur of [320, 390, 1440]) {
    test(`pas de débordement horizontal à ${largeur} px`, async ({ page }) => {
      await page.setViewportSize({ width: largeur, height: 900 });
      await page.goto(URL_PAGE, { waitUntil: "domcontentloaded" });
      const debordement = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(debordement).toBeLessThanOrEqual(0);
    });
  }
});
