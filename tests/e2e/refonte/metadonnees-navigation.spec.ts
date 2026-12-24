import { test, expect } from "@playwright/test";

/**
 * Fiche 147 — un clic interne très précoce ne laisse pas les métadonnées de la page quittée.
 *
 * Le défaut n'existe qu'entre deux instants : le lien est déjà pris en main par React, les métadonnées pas encore
 * (`docs/seo/ENQUETE-147-METADONNEES.md`). Le processeur est ralenti 6 fois et le clic part dans la page dès que
 * React tient le lien. Le test vérifie qu'il a bien cliqué dans cette fenêtre : sinon il ne prouverait rien.
 */
test.skip(
  ({ browserName }) => browserName !== "chromium",
  "ralentir le processeur : Chromium seul",
);
test.describe.configure({ timeout: 90_000 });

for (const depart of ["/fr/contact", "/fr/a-propos"]) {
  test(`${depart} quittée avant la reprise de ses métadonnées : le head ne garde que celles de /fr/tarifs`, async ({
    page,
  }) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
    await page.addInitScript(() => {
      const tenu = (n: Element | null) =>
        !!n && Object.keys(n).some((cle) => cle.startsWith("__reactFiber$"));
      const canal = new MessageChannel();
      canal.port1.onmessage = () => {
        const lien = document.querySelector<HTMLAnchorElement>('a[href="/fr/tarifs"]');
        if (!lien || !tenu(lien)) {
          setTimeout(() => canal.port2.postMessage(0), 0);
          return;
        }
        const titre = document.head.querySelector("title");
        Object.assign(window, { __avantReprise: !!titre && !tenu(titre) });
        lien.click();
      };
      canal.port2.postMessage(0);
    });
    await page.goto(depart, { waitUntil: "commit" });
    await page.waitForURL("**/fr/tarifs", { waitUntil: "commit", timeout: 60_000 });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    await expect(page.locator('.p27[data-page="tarifs"]')).toBeVisible();

    // Défini seulement si la navigation est restée interne ; vrai seulement si le clic a précédé la reprise.
    expect(
      await page.evaluate(() => (window as unknown as { __avantReprise?: boolean }).__avantReprise),
    ).toBe(true);

    const canonique = page.locator('head > link[rel="canonical"]');
    await expect(canonique.and(page.locator('[href$="/fr/tarifs"]'))).toHaveCount(1);
    await expect(canonique).toHaveCount(1);
    for (const balise of ["title", 'meta[name="description"]', 'meta[name="robots"]']) {
      await expect(page.locator(`head > ${balise}`)).toHaveCount(1);
    }
    // Les balises partagées sont toujours là.
    expect(await page.locator('head > link[rel~="icon"]').count()).toBeGreaterThan(0);
    await expect(page.locator('head > meta[name="viewport"]')).toHaveCount(1);
  });
}
