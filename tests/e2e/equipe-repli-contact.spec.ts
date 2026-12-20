import { expect, test } from "@playwright/test";

/**
 * Une adresse de collaborateur qui n'existe pas (ou plus) renvoie, côté serveur, vers le formulaire
 * d'Axion-IA.com : jamais de 404. La ligne discrète ne s'affiche qu'à l'arrivée par `#formulaire`.
 */
const LIGNE = "Votre message arrive directement chez Axion-IA.com, qui vous répond.";

test("une adresse inconnue renvoie en 307 vers le formulaire (en-tête HTTP)", async ({
  request,
}) => {
  const r = await request.get("/fr/equipe/slug-qui-nexiste-pas", { maxRedirects: 0 });
  expect(r.status()).toBe(307);
  expect(r.headers()["location"] ?? "").toContain("/fr/contact?depuis=relais-equipe#formulaire");
});

test("la ligne est visible par `#formulaire`, absente sinon, sans décalage de mise en page", async ({
  page,
}) => {
  await page.goto("/fr/contact", { waitUntil: "domcontentloaded" });
  await expect(page.getByText(LIGNE)).toBeHidden();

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
    await expect(page.getByText(LIGNE)).toBeVisible();
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBe(0);
  }
});
