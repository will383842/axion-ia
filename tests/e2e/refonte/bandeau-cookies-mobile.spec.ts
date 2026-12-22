import { test, expect } from "@playwright/test";

/**
 * Bandeau cookies de la refonte 2027 à 390 px : compact, non bloquant, refus aussi facile que l'accord.
 * Page publique (l'en-tête v2027 est allumé) : aucune connexion admin. Mise en page seulement ;
 * la logique de consentement a ses propres tests (`CookieConsent.spec.tsx`).
 */
test.use({ viewport: { width: 390, height: 844 } });

test.describe("bandeau cookies, téléphone 390 px", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/fr");
    await expect(page.locator("#cookie-consent-body")).toBeVisible();
  });

  test("compact : au plus 20 % de l'écran, cibles de 44 px, refus = accord", async ({ page }) => {
    const bandeau = page.locator("[data-cookies-2027]");
    await expect(bandeau).toHaveCount(1);
    const boite = await bandeau.boundingBox();
    expect(boite!.height).toBeLessThanOrEqual(844 * 0.2);

    const refuser = await page.locator('button[data-consent="declined"]').boundingBox();
    const accepter = await page.locator('button[data-consent="accepted"]').boundingBox();
    const perso = await page.locator('[aria-controls="cookie-consent-perso"]').boundingBox();
    for (const b of [refuser, accepter, perso]) {
      expect(b!.height).toBeGreaterThanOrEqual(44);
      expect(b!.width).toBeGreaterThanOrEqual(44);
    }
    // Refuser et Accepter : même taille, même rangée.
    expect(Math.abs(refuser!.width - accepter!.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(refuser!.height - accepter!.height)).toBeLessThanOrEqual(1);
    expect(Math.abs(refuser!.y - accepter!.y)).toBeLessThanOrEqual(1);
    // Aucun débordement horizontal.
    const ecart = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(ecart).toBeLessThanOrEqual(0);
  });

  test("non bloquant : « Personnaliser » ouvert reste sous la moitié de l'écran, boutons atteignables", async ({
    page,
  }) => {
    await page.locator('[aria-controls="cookie-consent-perso"]').click();
    await expect(page.locator("#cookie-consent-perso")).toBeVisible();
    const boite = await page.locator("[data-cookies-2027]").boundingBox();
    expect(boite!.height).toBeLessThanOrEqual(844 * 0.5 + 1);
    await expect(page.locator('button[data-consent="declined"]')).toBeInViewport();
    await expect(page.locator('button[data-consent="accepted"]')).toBeInViewport();
  });

  test("refuser ferme le bandeau et enregistre « declined »", async ({ page }) => {
    await page.locator('button[data-consent="declined"]').click();
    await expect(page.locator("[data-cookies-2027]")).toHaveCount(0);
    const choix = await page.evaluate(() => localStorage.getItem("axion-cookie-consent-v2"));
    expect(choix).toBe("declined");
  });
});
