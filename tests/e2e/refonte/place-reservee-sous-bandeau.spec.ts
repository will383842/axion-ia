import { test, expect, type Page } from "@playwright/test";

/**
 * Le bandeau des cookies, fixé en bas de l'écran, ne doit rien couvrir une fois la page défilée jusqu'au bout.
 * - Page publique ordinaire : la page lui réserve sa hauteur, puis rend la place après la réponse.
 * - Portail 2027 : le bandeau n'est pas affiché (`nav-2027.css`), donc aucune place n'est réservée. Avant, il cachait
 *   le bouton final de ces pages. Aucune connexion ni jeton requis.
 */
const BANDEAU = "#cookie-consent-banner";

/** Écart entre le bas du contenu et le haut du bandeau, page défilée au bout (négatif = couvert). */
async function degagementEnFinDePage(page: Page): Promise<number> {
  return page.evaluate((sel) => {
    document.documentElement.style.scrollBehavior = "auto";
    window.scrollTo(0, document.documentElement.scrollHeight);
    // Le bas de la page : pied public compris, c'est lui que le bandeau couvrirait.
    const contenu = Math.max(
      document.querySelector("#main")!.getBoundingClientRect().bottom,
      document.querySelector('[data-chrome="pied-public"]')!.getBoundingClientRect().bottom,
    );
    return document.querySelector(sel)!.getBoundingClientRect().top - contenu;
  }, BANDEAU);
}

for (const [nom, viewport] of [
  ["téléphone 390 px", { width: 390, height: 844 }],
  ["ordinateur 1280 px", { width: 1280, height: 800 }],
] as const) {
  test.describe(`place réservée sous le bandeau, ${nom}`, () => {
    test.use({ viewport });

    test("page publique : la fin de la page passe au-dessus du bandeau, puis la place est rendue", async ({
      page,
    }) => {
      await page.goto("/fr/contact");
      await expect(page.locator(BANDEAU)).toBeVisible();
      expect(await degagementEnFinDePage(page)).toBeGreaterThanOrEqual(0);

      await page.locator('button[data-consent="declined"]').click();
      await expect(page.locator(BANDEAU)).toHaveCount(0);
      await expect(page.locator("body")).toHaveCSS("padding-bottom", "0px");
    });

    test("portail : bandeau non affiché, aucune place réservée", async ({ page }) => {
      await page.goto("/fr/portail/demander-acces");
      await expect(page.locator('[data-refonte="2027"][data-page="portail"]')).toHaveCount(1);
      await expect(page.locator(BANDEAU)).toBeHidden();
      await expect(page.locator("body")).toHaveCSS("padding-bottom", "0px");
    });
  });
}
