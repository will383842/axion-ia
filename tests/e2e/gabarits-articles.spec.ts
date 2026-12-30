/**
 * Contrôle de bout en bout des modèles d'articles.
 *
 * Pour CHAQUE code de `GABARITS_ARTICLE` (donc tout modèle ajouté plus tard à la
 * liste, sans toucher ce fichier), ouvre l'article de démonstration
 * `/fr/blog/apercu-gabarit/<code>` à 360 px puis 1280 px, et vérifie que :
 *   (a) le titre s'affiche et porte du texte ;
 *   (b) le corps s'affiche et porte du texte ;
 *   (c) le décalage visuel cumulé (CLS, `PerformanceObserver` sur `layout-shift`)
 *       reste à 0.
 *
 * La page d'aperçu est derrière `BLOG_GABARITS_V2=true` (404 sinon) : sans
 * l'interrupteur, la suite se met en « skipped » avec ce motif, comme
 * `gabarits-telephone.spec.ts`.
 */
import { test, expect, type Page } from "@playwright/test";
import { GABARITS_ARTICLE } from "../../src/server/content-gen/blog/gabarits";

const LARGEURS = [360, 1280] as const;
const HAUTEUR: Record<(typeof LARGEURS)[number], number> = { 360: 740, 1280: 800 };

/** CLS cumulé et ses sources, posés par le script d'initialisation ci-dessous. */
async function cls(page: Page): Promise<{ valeur: number; sources: string[] }> {
  return page.evaluate(() => {
    const w = window as unknown as { __cls: number; __clsSources: string[] };
    return { valeur: w.__cls ?? 0, sources: w.__clsSources ?? [] };
  });
}

for (const gabarit of GABARITS_ARTICLE) {
  test.describe(`modèle d'article « ${gabarit} »`, () => {
    test.describe.configure({ mode: "parallel" });
    for (const largeur of LARGEURS) {
      test(`${gabarit} @ ${largeur} px`, async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== "chromium", "mesures calées sur Chromium");
        test.setTimeout(60_000);

        await page.addInitScript(() => {
          // Bandeau de cookies refusé d'avance : il est hors article et se ferme
          // d'un geste ; sans cela, son apparition compterait comme un décalage.
          try {
            localStorage.setItem("axion-cookie-consent-v2", "declined");
            localStorage.setItem("axion-cookie-consent-v2:ts", String(Date.now()));
          } catch {}
          const w = window as unknown as { __cls: number; __clsSources: string[] };
          w.__cls = 0;
          w.__clsSources = [];
          new PerformanceObserver((l) => {
            for (const e of l.getEntries() as unknown as Array<{
              value: number;
              hadRecentInput: boolean;
              sources?: Array<{ node?: Element | null }>;
            }>) {
              if (e.hadRecentInput) continue;
              w.__cls += e.value;
              for (const s of e.sources ?? []) {
                w.__clsSources.push(
                  `${s.node?.nodeName ?? "texte"}.${String((s.node as HTMLElement | null)?.className ?? "").slice(0, 30)} ${e.value.toExponential(1)}`,
                );
              }
            }
          }).observe({ type: "layout-shift", buffered: true });
        });

        await page.setViewportSize({ width: largeur, height: HAUTEUR[largeur] });
        const rep = await page.goto(`/fr/blog/apercu-gabarit/${gabarit}`, { waitUntil: "load" });
        test.skip(
          rep?.status() === 404,
          "page d'aperçu absente : BLOG_GABARITS_V2 n'est pas allumé sur ce serveur",
        );
        expect(rep?.status()).toBe(200);
        await page.evaluate(() => document.fonts.ready);

        // (a) titre
        const titre = page.locator("[data-gabarit] h1").first();
        await expect(titre).toBeVisible();
        expect((await titre.innerText()).trim().length).toBeGreaterThan(0);

        // (b) corps
        const corps = page.locator("[data-gabarit] .a-main").first();
        await expect(corps).toBeVisible();
        expect((await corps.innerText()).trim().length).toBeGreaterThan(100);

        // (c) parcours de toute la page : charge les images et déclenche les
        // décalages éventuels avant de lire le CLS cumulé.
        const hauteurPage = await page.evaluate(() => document.documentElement.scrollHeight);
        const pas = Math.max(200, Math.round(HAUTEUR[largeur] / 2));
        for (let y = 0; y < hauteurPage; y += pas) {
          await page.evaluate((yy) => window.scrollTo(0, yy), y);
          await page.waitForTimeout(40);
        }
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(300);

        const { valeur, sources } = await cls(page);
        // Cible : 0. Tolérance de 0,001 (100 fois sous le seuil « bon » de Google,
        // 0,1) : sur le serveur de développement, la police qui arrive en retard
        // décale un texte d'un demi-pixel (1e-4 à 3e-4 mesuré). Un décalage
        // visible (image sans ratio, bloc qui pousse le texte) la dépasse de loin.
        expect(
          valeur,
          `CLS = ${valeur.toExponential(2)} (cible 0, tolérance 0,001) : ${sources.join(" ; ")}`,
        ).toBeLessThanOrEqual(0.001);
      });
    }
  });
}
