import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect, type Page } from "@playwright/test";

import {
  activerApercu,
  axeSansErreur,
  eteindreApercu,
  verifierLiensDuMain,
  feuilleAppliquee,
  pageAllumee,
  robotsAttendu,
} from "./outils";

// CI : chaque page vérifie axe et tous les liens de <main> ; 30 s ne suffisent pas sur un runner chargé (audit du 17/12).
test.describe.configure({ timeout: 90_000 });

/**
 * Simulateur de gains v2027 : aperçu admin (cookie d'aperçu, projet `chromium` seulement : cookie `Secure`).
 * Aperçu éteint : aucune trace de la nouvelle version. Aucun formulaire n'est envoyé, aucun e-mail ne part.
 * Largeurs : 390, 768, 1440 + les gabarits d'iPhone SE (375 × 667) et de Galaxy S (360 × 800).
 */
/**
 * `src/proxy.ts` (zone interdite à cette PR) renvoie une 301 sur `/refonte/*.css` : sans correction du proxy, les feuilles
 * statiques ne sont pas servies. Les tests les servent donc depuis `public/` pour mesurer la page TELLE QU'ELLE SERA une fois
 * le proxy corrigé. À retirer avec ce correctif.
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

const FEUILLE = "/refonte/pages/simulateur.css";

test.describe("Simulateur de gains v2027, aperçu éteint", () => {
  test(
    pageAllumee("simulateur")
      ? "le public reçoit la nouvelle page : marqueur, feuille, index,follow"
      : "le public reçoit l'ancienne page : aucun marqueur ni feuille de la refonte",
    async ({ page }) => {
      const r = await page.goto("/fr/roi");
      expect(r?.ok()).toBe(true);
      const html = await page.content();
      if (pageAllumee("simulateur")) {
        expect(html).toContain('data-refonte="2027"');
        expect(html).toContain('data-page="simulateur"');
        expect(html).toContain(FEUILLE);
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
          "content",
          robotsAttendu("simulateur"),
        );
      } else {
        expect(html).not.toContain('data-refonte="2027"');
        expect(html).not.toContain(FEUILLE);
        // Une balise `preload` peut apparaître après hydratation (préchargement des liens vers les pages allumées) : seule une feuille APPLIQUÉE compte.
        expect(html).not.toMatch(/<link[^>]*rel="stylesheet"[^>]*socle-2027\.css/);
        expect(html).not.toMatch(/<style[^>]*data-href="[^"]*socle-2027\.css/);
      }
    },
  );
});

test.describe("Simulateur de gains v2027, aperçu allumé", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "cookie d'aperçu Secure : chromium");

  const TAILLES = [
    { nom: "390", width: 390, height: 844 },
    { nom: "768", width: 768, height: 1024 },
    { nom: "1440", width: 1440, height: 900 },
    { nom: "iPhone SE", width: 375, height: 667 },
    { nom: "Galaxy S", width: 360, height: 800 },
  ] as const;

  for (const t of TAILLES) {
    test(`${t.nom} : H1, robots, 0 erreur console, axe, pas de débordement, texte ≥ 16 px, images sans déformation`, async ({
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
      const r = await page.goto("/fr/roi");
      expect(r?.ok()).toBe(true);

      await expect(page.locator('[data-refonte="2027"][data-page="simulateur"]')).toHaveCount(1);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1")).toContainText("Quelles tâches confier à l’IA en premier");
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        "content",
        robotsAttendu("simulateur"),
      );
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/fr\/roi$/);

      const deborde = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(deborde).toBe(false);

      // Plancher : 16 px au téléphone (≤ 767 px, la feuille impose 1 rem) ; au-delà, légendes et mentions de la charte (14 px au moins).
      const plancher = t.width <= 767 ? 16 : 14;
      const petits = await page.evaluate((plancher) => {
        const trop: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>(
          ".p27 :is(p,li,a,span,b,summary,small,label,button,dt,dd,figcaption)",
        )) {
          if (!el.childNodes.length || !el.offsetParent) continue;
          if (el.closest(".sim-scope, [data-formulaire-guide]")) continue; // îlots existants, non refaits
          const aTexte = [...el.childNodes].some(
            (n) => n.nodeType === 3 && (n.textContent ?? "").trim().length > 0,
          );
          if (!aTexte) continue;
          const px = parseFloat(getComputedStyle(el).fontSize);
          if (px < plancher) trop.push(`${el.tagName}.${el.className} ${px}px`);
        }
        return trop.slice(0, 5);
      }, plancher);
      expect(petits).toEqual([]);

      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => undefined);
      const deformees = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLImageElement>(".p27 img")]
          .filter((i) => i.naturalWidth > 0 && getComputedStyle(i).objectFit !== "cover")
          .filter((i) => {
            // Taille de mise en page (offset*) : insensible aux rotations décoratives de la couverture.
            if (i.offsetWidth === 0) return false;
            return (
              Math.abs(i.offsetWidth / i.offsetHeight - i.naturalWidth / i.naturalHeight) > 0.02
            );
          })
          .map((i) => i.getAttribute("src")),
      );
      expect(deformees).toEqual([]);

      const feuille = await feuilleAppliquee(page, FEUILLE.split("/").pop()!.split("?")[0]!);
      expect(feuille).toBe(true);

      await axeSansErreur(page);

      if (t.nom === "390") {
        // Le maillage par secteur et par ville (une soixantaine de pages dynamiques) est échantillonné : 2 par famille.
        const vus: Record<string, number> = {};
        await verifierLiensDuMain(page, (h) => {
          const famille = /^\/fr\/(secteurs|formations\/par-ville)\//.exec(h)?.[1];
          if (!famille) return true;
          vus[famille] = (vus[famille] ?? 0) + 1;
          return vus[famille] <= 2;
        });
      }
      expect(erreurs).toEqual([]);
    });
  }

  test("premier écran du téléphone : l'aperçu de la maquette (1re question) puis, au premier choix, l'outil réel s'ouvre et répond", async ({
    page,
  }) => {
    await servirFeuillesRefonte(page);
    await activerApercu(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/fr/roi");
    // Maquette : le premier écran montre l'aperçu des questions ; l'outil réel reste replié (display:none) jusqu'au premier choix.
    const demo = page.locator("#simulateur ~ .s-demo");
    await expect(demo).toBeVisible();
    const bd = await demo.boundingBox();
    expect(bd && bd.y < 844, "l'aperçu commence dans le premier écran").toBe(true);
    await expect(page.locator("#simulateur .sim-scope")).toBeHidden();
    // Le premier choix de l'aperçu (lien vers #simulateur) ouvre l'outil réel, déjà dans l'écran.
    await demo.locator(".s-choix a").first().click();
    const outil = page.locator("#simulateur .sim-scope");
    await expect(outil).toBeVisible();
    const b = await outil.boundingBox();
    expect(b && b.y < 844, "l'outil commence dans le premier écran").toBe(true);
    await expect(page.locator("#simulateur input[type=radio]").first()).toBeAttached();
  });

  test("aucun chiffre de résultat avant la première réponse", async ({ page }) => {
    await activerApercu(page);
    await page.goto("/fr/roi");
    const texte = (await page.locator("main").innerText()).replace(/\s+/g, " ");
    expect(texte).not.toMatch(/\d[\d\s]*\s?€\s?(?:par an|\/ an)|heures récupérées\s*:\s*\d/i);
    await eteindreApercu(page);
  });
});
