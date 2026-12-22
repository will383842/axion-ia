import { test, expect } from "@playwright/test";
import { activerApercu, pageAllumee } from "./outils";

/**
 * La feuille d'une page ne déborde plus sur la page suivante (navigation côté client).
 *
 * Défaut d'origine (en ligne, décembre 2026) : la feuille de page était un `<style href precedence>`, que React 19
 * remonte dans `<head>` et ne retire jamais. Après /fr/implementation, `.p27 .band{background:var(--color-bg)}` de
 * mise-en-place.css restait active sur l'accueil et écrasait `.p27 .bras-v{background:var(--color-ink)}` : la section
 * « Bras droit IA » s'affichait blanche sur blanc. La feuille de page est maintenant un `<style data-feuille>`
 * ordinaire, démonté avec la page (cf. `src/components/pages-2027/socle/feuille-en-ligne.tsx`).
 */
const ENCRE = "rgb(20, 16, 14)"; // --color-ink

test("de /fr/implementation à /fr par un lien : la section « Bras droit IA » reste sombre", async ({
  page,
  browserName,
}) => {
  // Les deux pages sont allumées pour le public ; sinon, aperçu admin (cookie `Secure` : chromium seulement).
  if (!pageAllumee("accueil") || !pageAllumee("mise-en-place")) {
    test.skip(browserName !== "chromium", "cookie d'aperçu Secure : chromium seulement");
    await activerApercu(page);
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  const r = await page.goto("/fr/implementation");
  expect(r?.ok()).toBe(true);
  await expect(page.locator('.p27[data-page="mise-en-place"]')).toHaveCount(1);
  // Témoin : la feuille de la page quittée est bien là avant le départ (sinon le contrôle final ne prouverait rien).
  await expect(page.locator('style[data-feuille*="mise-en-place"]')).not.toHaveCount(0);

  // Navigation CÔTÉ CLIENT : un lien interne vers l'accueil, aucun rechargement du document.
  await page.waitForLoadState("networkidle"); // hydratation : le clic doit être pris par le routeur
  await page.evaluate(() => {
    (window as unknown as { __sansRechargement?: boolean }).__sansRechargement = true;
  });
  await page.locator('header a[href="/fr"]').first().click();
  await expect(page).toHaveURL(/\/fr\/?$/);
  await expect(page.locator('.p27[data-page="accueil"]')).toHaveCount(1);
  await expect(page.locator('.p27[data-page="mise-en-place"]')).toHaveCount(0);
  expect(
    await page.evaluate(
      () => (window as unknown as { __sansRechargement?: boolean }).__sansRechargement === true,
    ),
    "la navigation a rechargé le document : ce test ne prouve rien",
  ).toBe(true);

  const bras = page.locator(".p27 .bras-v");
  await expect(bras).toHaveCount(1);
  await expect(bras).toHaveCSS("background-color", ENCRE);
  expect(
    await page.evaluate(
      () => document.querySelectorAll('style[data-feuille*="mise-en-place"]').length,
    ),
  ).toBe(0);
  // Aucune feuille de PAGE remontée dans <head> : c'est ce qui la rendait indélogeable.
  expect(
    await page.evaluate(
      () =>
        [...document.head.querySelectorAll("style[data-href], style[data-feuille]")].filter((s) =>
          /\/refonte\/pages\//.test(
            (s.getAttribute("data-href") ?? "") + (s.getAttribute("data-feuille") ?? ""),
          ),
        ).length,
    ),
  ).toBe(0);
});
