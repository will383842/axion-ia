import { expect, test, type Page } from "@playwright/test";

/**
 * Hub des cas concrets (refonte 2027), page publique : tuiles entières, aucun débordement, ancre des filtres au début
 * des résultats, contour de focus visible sur fond sombre, hub joignable depuis le pied.
 */
const HUB = "/fr/cas-concrets";
const TAILLES = [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
] as const;

const debordement = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

for (const t of TAILLES) {
  test.describe(`hub des cas concrets, ${t.width} px`, () => {
    test.use({ viewport: t });

    test("cinq tuiles entières, aucun débordement horizontal, lien au pied", async ({ page }) => {
      const r = await page.goto(HUB);
      expect(r?.status()).toBe(200);
      await page.evaluate(() => document.fonts.ready);
      expect(await debordement(page)).toBeLessThanOrEqual(0);
      const tuiles = await page.locator(".ch-tuile a").evaluateAll((els) =>
        els.map((e) => {
          const b = e.getBoundingClientRect();
          return {
            nom: e.querySelector("b")?.textContent,
            entiere: e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1,
            aLEcran: b.left >= -1 && b.right <= window.innerWidth + 1,
          };
        }),
      );
      expect(tuiles).toHaveLength(5);
      for (const x of tuiles)
        expect(x, String(x.nom)).toMatchObject({ entiere: true, aLEcran: true });
      await expect(page.locator(`footer a[href="${HUB}"]`)).toHaveCount(1);
    });

    test("un filtre mène au début des résultats, sous l'en-tête", async ({ page }) => {
      await page.goto(HUB);
      const lien = page.locator(".ch-groupe[open] .ch-choix a").first();
      const cible = await lien.getAttribute("href");
      expect(cible).toMatch(/#resultats$/);
      await page.goto(cible!);
      const haut = () =>
        page.evaluate(() => {
          const entete = document.querySelector("header")!.getBoundingClientRect().bottom;
          return document.querySelector("#resultats")!.getBoundingClientRect().top - entete;
        });
      // Sous l'en-tête collant, et à moins de 60 px de lui : les cartes suivent aussitôt.
      await expect.poll(haut).toBeGreaterThanOrEqual(0);
      await expect.poll(haut).toBeLessThan(60);
      expect(await debordement(page)).toBeLessThanOrEqual(0);
    });
  });
}

test("focus clavier : contour ivoire sur la bande brique, brique dans la carte claire", async ({
  page,
}) => {
  await page.goto(HUB);
  const couleurs = await page.evaluate(() => {
    const jeton = (nom: string) => {
      const s = document.createElement("span");
      s.style.color = `var(${nom})`;
      document.body.append(s);
      const c = getComputedStyle(s).color;
      s.remove();
      return c;
    };
    return { ivoire: jeton("--color-mocha-fg"), brique: jeton("--color-terracotta") };
  });
  // Une touche d'abord : `:focus-visible` suit alors les mises au point par script.
  await page.keyboard.press("Tab");
  const bouton = page.locator("#echange .cc-btn-clair");
  await bouton.focus();
  await expect(bouton).toHaveCSS("outline-color", couleurs.ivoire);
  await expect(bouton).toHaveCSS("outline-style", "solid");
  const offre = page.locator("#echange .cc-offres a").first();
  await offre.focus();
  await expect(offre).toHaveCSS("outline-color", couleurs.brique);
});
