import { expect, test } from "@playwright/test";

/**
 * Une adresse de collaborateur jamais publiée répond 404 ; celle d'une fiche retirée renvoie, côté
 * serveur, vers le formulaire d'Axion-IA.com. Aucune ligne n'est ajoutée à /contact : la page ne bouge pas.
 */

test("une adresse jamais publiée répond 404, sans redirection", async ({ request }) => {
  const r = await request.get("/fr/equipe/slug-qui-nexiste-pas", { maxRedirects: 0 });
  expect(r.status()).toBe(404);
  expect(r.headers()["location"] ?? "").toBe("");
});

test("l'arrivée par `#formulaire` ne décale pas la page (CLS = 0)", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __cls: number }).__cls = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[])
        if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  for (const taille of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(taille);
    await page.goto("/fr/contact?depuis=relais-equipe#formulaire", {
      waitUntil: "domcontentloaded",
    });
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBe(0);
  }
});
