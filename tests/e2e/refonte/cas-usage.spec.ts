import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect, type Page } from "@playwright/test";

import {
  activerApercu,
  axeSansErreur,
  eteindreApercu,
  feuilleAppliquee,
  pageAllumee,
  robotsAttendu,
  verifierLiensDuMain,
} from "./outils";

// CI : chaque page vérifie axe et tous les liens de <main> ; 30 s ne suffisent pas sur un runner chargé.
test.describe.configure({ timeout: 90_000 });

/**
 * `src/proxy.ts` (zone interdite à cette PR) renvoie une 301 sur `/refonte/*.css` : les tests servent donc les feuilles
 * statiques depuis `public/` (même contournement que les autres specs de la refonte). À retirer avec le correctif du proxy.
 */
async function servirFeuillesRefonte(page: Page): Promise<void> {
  await page.route(/\/refonte\/.+\.(css|js|svg)(\?.*)?$/, async (route) => {
    const u = new URL(route.request().url());
    const f = resolve(
      process.cwd(),
      "public",
      u.pathname.replace(/^\/fr(?=\/refonte)/, "").slice(1),
    );
    if (!existsSync(f)) return route.continue();
    const type = f.endsWith(".css")
      ? "text/css"
      : f.endsWith(".js")
        ? "text/javascript"
        : "image/svg+xml";
    return route.fulfill({ status: 200, contentType: type, body: readFileSync(f) });
  });
}

/**
 * « Ce que l'IA fait pour vous » (page d'ensemble) et ses trois cas pilotes, v2027 : aperçu admin (cookie d'aperçu, projet
 * `chromium` seulement : cookie `Secure`). Les deux clés (`cas-usage-hub`, `cas-usage`) vont ensemble : à « ancienne »,
 * sans aperçu, la route répond 404 et aucune trace de la refonte n'est servie ; à « nouvelle » (lot 3), le public reçoit
 * la page, indexable. L'état est lu dans `pages.ts` (`pageAllumee`). Aucun formulaire dans ces pages.
 * Largeurs : 390 et 1440 (maquettes), plus 768.
 */
const PAGES = [
  {
    cle: "cas-usage-hub",
    feuille: "cas-usage-hub.css",
    chemin: "/fr/ce-que-l-ia-fait",
    h1: "Ce que l’IA fait pour vous, et ce que vous validez",
  },
  {
    cle: "cas-usage",
    feuille: "cas-usage-tableau.css",
    chemin: "/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel",
    h1: "Vos chiffres à jour, sans recopier Excel",
  },
  {
    cle: "cas-usage",
    feuille: "cas-usage-emails.css",
    chemin: "/fr/ce-que-l-ia-fait/trier-les-e-mails",
    h1: "Vos e-mails triés par l’IA, vos réponses préparées",
  },
  {
    cle: "cas-usage",
    feuille: "cas-usage-veille.css",
    chemin: "/fr/ce-que-l-ia-fait/veille-appels-d-offres",
    h1: "Votre veille d’appels d’offres faite par l’IA, les bons marchés repérés à temps",
  },
] as const;

const TAILLES = [
  { nom: "390", width: 390, height: 844 },
  { nom: "768", width: 768, height: 1024 },
  { nom: "1440", width: 1440, height: 900 },
] as const;

for (const p of PAGES) {
  test.describe(`${p.chemin} v2027, aperçu éteint`, () => {
    test(
      pageAllumee(p.cle)
        ? "route ouverte : 200, marqueur et feuille de la refonte, index,follow"
        : "route fermée : 404, aucun marqueur ni feuille de la refonte",
      async ({ page }) => {
        const r = await page.goto(p.chemin);
        const html = await page.content();
        if (pageAllumee(p.cle)) {
          expect(r?.status()).toBe(200);
          expect(html).toContain('data-refonte="2027"');
          expect(html).toContain(p.feuille);
          await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
            "content",
            robotsAttendu(p.cle),
          );
        } else {
          expect(r?.status()).toBe(404);
          expect(html).not.toContain('data-refonte="2027"');
          expect(html).not.toContain(p.feuille);
        }
      },
    );
  });

  test.describe(`${p.chemin} v2027, aperçu allumé`, () => {
    test.skip(({ browserName }) => browserName !== "chromium", "cookie d'aperçu Secure : chromium");

    for (const t of TAILLES) {
      test(`${t.nom} : H1, robots, 0 erreur console, axe, pas de débordement, liens en 200`, async ({
        page,
      }) => {
        const erreurs: string[] = [];
        page.on("pageerror", (e) => erreurs.push(e.message));
        page.on("console", (m) => {
          if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text()))
            erreurs.push(m.text());
        });

        await servirFeuillesRefonte(page);
        await activerApercu(page);
        await page.setViewportSize({ width: t.width, height: t.height });
        const r = await page.goto(p.chemin);
        expect(r?.ok()).toBe(true);

        await expect(page.locator(`[data-refonte="2027"][data-page="${p.cle}"]`)).toHaveCount(1);
        await expect(page.locator("h1")).toHaveCount(1);
        await expect(page.locator("h1")).toHaveText(p.h1);
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
          "content",
          robotsAttendu(p.cle),
        );
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
          "href",
          new RegExp(`${p.chemin}$`),
        );

        const deborde = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
        );
        expect(deborde).toBe(false);

        const feuille = await feuilleAppliquee(page, p.feuille);
        expect(feuille).toBe(true);

        // Animations coupées pour axe : le fondu à 55 % de la démonstration de la veille donne un faux contraste, au hasard du timing.
        await page.emulateMedia({ reducedMotion: "reduce" });
        await axeSansErreur(page);

        if (t.nom === "390") {
          await verifierLiensDuMain(page);
        }
        expect(erreurs).toEqual([]);
      });
    }

    test("aucun JavaScript client propre à la page : aucune balise <script src> de la refonte", async ({
      page,
    }) => {
      await activerApercu(page);
      await page.goto(p.chemin);
      const html = await page.content();
      expect(html).not.toMatch(/<script[^>]+src="[^"]*\/refonte\//);
      await eteindreApercu(page);
    });
  });
}
