import { expect, test as base, type Page } from "@playwright/test";

/**
 * Une adresse de collaborateur jamais en ligne répond 404 ; celle qui a été en ligne renvoie, côté
 * serveur, vers le formulaire d'Axion-IA.com. Aucune ligne n'est ajoutée à /contact : la page ne bouge pas.
 */

// Sans écran, Chromium arrondit chaque lettre au pixel : le zéro y est hors d'atteinte sans changer le
// dessin. Ici seulement, arrondi coupé. Cet essai ne mesure donc plus le décalage dû à cet arrondi
// (jusqu'à 0,0019 sur certains Chrome).
const test = base.extend<object, object>({
  launchOptions: [
    async ({ browserName, launchOptions }, use) => {
      const args = [...(launchOptions.args ?? []), "--font-render-hinting=none"];
      await use(browserName === "chromium" ? { ...launchOptions, args } : launchOptions);
    },
    { scope: "worker" },
  ],
});

test("une adresse jamais en ligne répond 404, sans redirection, fiche et sous-page de contact", async ({
  request,
}) => {
  for (const chemin of ["slug-qui-nexiste-pas", "slug-qui-nexiste-pas/contact"]) {
    const r = await request.get(`/fr/equipe/${chemin}`, { maxRedirects: 0 });
    expect(r.status(), chemin).toBe(404);
    expect(r.headers()["location"] ?? "", chemin).toBe("");
  }
});

/** Décalages mesurés par le navigateur, avec les éléments déplacés (nommés dans le message d'échec). */
type Decalage = { valeur: number; sources: string[] };
const lireDecalages = (page: Page) =>
  page.evaluate(() => (window as unknown as { __decalages: Decalage[] }).__decalages);

for (const taille of [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  for (const police of ["rapide", "après le premier affichage"] as const) {
    // Une page NEUVE par cas : rouvrir la même adresse avec `#formulaire` ne recharge rien.
    test(`l'arrivée par \`#formulaire\` ne décale pas la page (CLS = 0), ${taille.width} px, police ${police}`, async ({
      page,
    }) => {
      await page.setViewportSize(taille);
      await page.addInitScript(() => {
        const w = window as unknown as { __decalages: Decalage[] };
        w.__decalages = [];
        type Entree = PerformanceEntry & {
          value: number;
          hadRecentInput: boolean;
          sources: { node: Node | null; previousRect: DOMRect; currentRect: DOMRect }[];
        };
        const nom = (n: Node | null) => {
          const e = n instanceof Element ? n : n?.parentElement;
          return `${e?.tagName ?? "?"}.${e?.getAttribute("class") ?? ""} « ${(n?.textContent ?? "").trim().slice(0, 30)} »`;
        };
        new PerformanceObserver((l) => {
          for (const e of l.getEntries() as Entree[])
            if (!e.hadRecentInput)
              w.__decalages.push({
                valeur: e.value,
                sources: e.sources.map(
                  (s) =>
                    `${nom(s.node)} x ${s.previousRect.x}→${s.currentRect.x}, y ${s.previousRect.y}→${s.currentRect.y}`,
                ),
              });
        }).observe({ type: "layout-shift", buffered: true });
      });
      // Machine chargée = police reçue après le premier affichage. On provoque ce cas au lieu de le subir.
      let livrer = () => {};
      const livraison = new Promise<void>((r) => (livrer = r));
      let polices = 0;
      if (police !== "rapide")
        await page.route(/\.woff2(\?|$)/, async (route) => {
          polices += 1;
          await livraison;
          await route.continue();
        });
      await page.goto("/fr/contact?depuis=relais-equipe#formulaire", {
        waitUntil: "domcontentloaded",
      });
      await page.waitForFunction(
        () => performance.getEntriesByName("first-contentful-paint").length > 0,
      );
      await expect(page.locator("#formulaire")).toBeInViewport();
      await page.waitForTimeout(500);
      livrer();
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      await page.waitForTimeout(500);
      // Preuves que la mesure a bien eu lieu avec la vraie police, et qu'elle a été retenue si demandé.
      expect(await page.evaluate(() => document.fonts.check('700 16px "Manrope 2027"'))).toBe(true);
      if (police !== "rapide") expect(polices).toBeGreaterThan(0);
      expect(await lireDecalages(page)).toEqual([]);
    });
  }
}
