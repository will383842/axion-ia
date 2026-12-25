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

// Comme les autres tests de ce dossier : projet `chromium` seulement (seul navigateur où ce parcours a été vérifié).
test.skip(
  ({ browserName }) => browserName !== "chromium",
  "parcours vérifié sur chromium seulement",
);

test("/fr, puis /fr/implementation, puis retour à /fr par un lien : la section « Bras droit IA » reste sombre", async ({
  page,
}) => {
  // Les deux pages sont allumées pour le public ; sinon, aperçu admin.
  if (!pageAllumee("accueil") || !pageAllumee("mise-en-place")) await activerApercu(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  const sansRechargement = (): Promise<boolean> =>
    page.evaluate(() => (window as unknown as { __depart?: boolean }).__depart === true);

  // 1. Chargement de l'accueil. MESURÉ : le défaut ne se voyait que si l'accueil avait été chargé EN PREMIER (sa
  //    feuille, déjà dans <head>, n'y était pas réécrite au retour : celle de la page visitée ensuite, posée après,
  //    gagnait). Ouvrir directement /fr/implementation puis aller à /fr ne le montrait pas : l'aller-retour, si.
  const r = await page.goto("/fr");
  expect(r?.ok()).toBe(true);
  const bras = page.locator(".p27 .bras-v");
  await expect(bras).toHaveCount(1);
  await expect(bras).toHaveCSS("background-color", ENCRE);
  // Hydratation : les clics doivent être pris par le routeur. Délai borné (une page qui ne se tait jamais ne doit pas
  // consommer le budget du test) ; si l'hydratation n'est pas finie, le contrôle « sans rechargement » le dira.
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
  await page.evaluate(() => {
    (window as unknown as { __depart?: boolean }).__depart = true;
  });

  // 2. Vers /fr/implementation par un lien interne (pied de page) : navigation CÔTÉ CLIENT, aucun rechargement.
  await page.locator('footer a[href="/fr/implementation"]').first().click();
  await expect(page).toHaveURL(/\/fr\/implementation\/?$/);
  await expect(page.locator('.p27[data-page="mise-en-place"]')).toHaveCount(1);
  // Témoin : la feuille de cette page est bien là avant le départ (sinon le contrôle final ne prouverait rien).
  await expect(page.locator('style[data-feuille*="mise-en-place"]')).not.toHaveCount(0);

  // 3. Retour à l'accueil par un lien interne (en-tête), toujours sans rechargement.
  await page.locator('header a[href="/fr"]').first().click();
  await expect(page).toHaveURL(/\/fr\/?$/);
  await expect(page.locator('.p27[data-page="accueil"]')).toHaveCount(1);
  await expect(page.locator('.p27[data-page="mise-en-place"]')).toHaveCount(0);
  expect(
    await sansRechargement(),
    "une navigation a rechargé le document : ce test ne prouve rien",
  ).toBe(true);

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
