import { test, expect } from "@playwright/test";

/**
 * Audit GEO du 22/12/2026 (rapport `docs/refonte/audit-qualite/seo-geo.md`), rendu réel, pages en ligne (aucun aperçu) :
 *  - S6 : le title d'une 404 ne double plus la marque, que l'adresse soit inconnue ou qu'une page appelle `notFound()` ;
 *  - S10 : `/fr/plan-du-site` ne défile pas en largeur à 360 et 390 px, et ses cibles tactiles font 44 px au moins.
 */

const TITRE_404 = "Page introuvable · Axion-IA.com";

test.describe("S6 : title de la page 404", () => {
  // Le HTML servi, sans JavaScript : c'est ce que lisent les robots, et ce que l'audit a relevé.
  for (const chemin of [
    "/fr/cette-page-n-existe-pas",
    // `notFound()` appelé depuis une route qui existe, avec un slug sûrement inconnu.
    "/fr/secteurs/page-inexistante-zz9",
    "/fr/glossaire/terme-inconnu-de-l-audit",
  ]) {
    test(`${chemin} : « ${TITRE_404} » dans le HTML servi`, async ({ request }) => {
      const reponse = await request.get(chemin, { maxRedirects: 0 });
      expect(reponse.status()).toBe(404);
      const html = await reponse.text();
      const titres = [...html.matchAll(/<title>([^<]*)<\/title>/g)].map((m) => m[1]);
      expect(titres).toEqual([TITRE_404]);
      expect(html).not.toContain("Page not found");
      expect(html).toMatch(/<meta name="robots" content="noindex[^"]*"/);
    });
  }

  test("adresse inconnue, dans le navigateur : le title reste celui de la 404", async ({
    page,
  }) => {
    const reponse = await page.goto("/fr/cette-page-n-existe-pas");
    expect(reponse?.status()).toBe(404);
    await expect(page).toHaveTitle(TITRE_404);
  });
});

test.describe("S10 : /fr/plan-du-site au téléphone", () => {
  for (const largeur of [360, 390]) {
    test(`${largeur} px : aucun défilement horizontal, cibles tactiles de 44 px au moins`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: largeur, height: 844 });
      const reponse = await page.goto("/fr/plan-du-site");
      expect(reponse?.status()).toBe(200);
      await expect(page.locator("main h1")).toHaveCount(1);

      const mesure = await page.evaluate(() => {
        const racine = document.documentElement;
        const cibles = [
          ...document.querySelectorAll<HTMLElement>(
            "main a[href], main button, main summary, main input",
          ),
        ]
          .map((e) => {
            const r = e.getBoundingClientRect();
            return {
              nom: (e.textContent ?? "").trim().slice(0, 40) || e.tagName,
              largeur: Math.round(r.width),
              hauteur: Math.round(r.height),
            };
          })
          .filter((c) => c.largeur > 0 && c.hauteur > 0);
        return {
          largeurPage: Math.max(racine.scrollWidth, document.body.scrollWidth),
          largeurEcran: racine.clientWidth,
          cibles,
        };
      });

      expect(mesure.largeurPage).toBeLessThanOrEqual(mesure.largeurEcran);
      expect(mesure.cibles.length).toBeGreaterThan(40);
      expect(mesure.cibles.filter((c) => c.hauteur < 44 || c.largeur < 44)).toEqual([]);
    });
  }
});
