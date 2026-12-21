import { test, expect } from "@playwright/test";

import {
  activerApercu,
  axeSansErreur,
  eteindreApercu,
  verifierLiensDuMain,
  feuilleAppliquee,
  pageStable,
  pageAllumee,
  robotsAttendu,
} from "./outils";

/**
 * FAQ et AI Act v2027 : aperçu admin (cookie d'aperçu, projet `chromium` seulement : cookie `Secure`).
 * Aperçu éteint : aucune trace de la nouvelle version. Quatre routes : hub, thématique, fiche, AI Act.
 * Largeurs : 390, 768, 1440 + petits écrans (iPhone SE 375, Galaxy S 360).
 */
const ROUTES = [
  { cle: "faq", chemin: "/fr/faq", h1: "Questions fréquentes sur l’IA en entreprise" },
  {
    cle: "faq-thematique",
    chemin: "/fr/faq/par-thematique/process",
    h1: "Questions sur le déroulé d’une mission et vos données",
  },
  {
    cle: "faq-fiche",
    chemin: "/fr/faq/securite-donnees-ia",
    h1: "Mes données sont-elles partagées ?",
  },
  {
    cle: "ai-act",
    chemin: "/fr/faq/ai-act-2026",
    // Titre de la page livrée (contenu-2027.ts, AI_ACT.h1 ; verrouillé par faq-2027.spec.tsx) : le titre
    // « Ce que l’AI Act change pour votre entreprise » est celui de l'ancienne page, plus de la refonte.
    h1: "quelles obligations pour une entreprise",
  },
] as const;

test.describe("FAQ et AI Act v2027, aperçu éteint", () => {
  for (const r of ROUTES) {
    test(
      pageAllumee(r.cle)
        ? `${r.chemin} : le public reçoit la nouvelle page : marqueur, feuille, index,follow`
        : `${r.chemin} : le public reçoit l'ancienne page, aucun marqueur ni feuille de la refonte`,
      async ({ page }) => {
        const rep = await page.goto(r.chemin);
        expect(rep?.ok()).toBe(true);
        const html = await page.content();
        if (pageAllumee(r.cle)) {
          expect(html).toContain(`data-page="${r.cle}"`);
          expect(html).toContain("/refonte/pages/faq.css");
          await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
            "content",
            robotsAttendu(r.cle),
          );
        } else {
          expect(html).not.toContain('data-refonte="2027"');
          expect(html).not.toContain("/refonte/pages/faq.css");
          // Une balise `preload` peut apparaître après hydratation (préchargement des liens vers les pages allumées) : seule une feuille APPLIQUÉE compte.
          expect(html).not.toMatch(/<link[^>]*rel="stylesheet"[^>]*socle-2027\.css/);
          expect(html).not.toMatch(/<style[^>]*data-href="[^"]*socle-2027\.css/);
        }
      },
    );
  }
});

const LARGEURS = [
  { nom: "Galaxy S", largeur: 360, hauteur: 780 },
  { nom: "iPhone SE", largeur: 375, hauteur: 667 },
  { nom: "390", largeur: 390, hauteur: 844 },
  { nom: "768", largeur: 768, hauteur: 1024 },
  { nom: "1440", largeur: 1440, hauteur: 900 },
] as const;

test.describe("FAQ et AI Act v2027, aperçu allumé", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "cookie d'aperçu Secure : chromium");

  for (const route of ROUTES)
    for (const { nom, largeur, hauteur } of LARGEURS) {
      test(`${route.chemin} · ${nom} (${largeur} px) : H1, robots, 0 erreur console, axe, liens, rien ne déborde, images non déformées`, async ({
        page,
      }) => {
        const erreurs: string[] = [];
        page.on("pageerror", (e) => erreurs.push(e.message));
        page.on("console", (m) => {
          if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text()))
            erreurs.push(m.text());
        });

        await activerApercu(page);
        await page.setViewportSize({ width: largeur, height: hauteur });
        const r = await page.goto(route.chemin);
        expect(r?.ok()).toBe(true);

        await expect(page.locator(`[data-refonte="2027"][data-page="${route.cle}"]`)).toHaveCount(
          1,
        );
        await expect(page.locator("h1")).toHaveCount(1);
        await expect(page.locator("h1")).toContainText(route.h1);
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
          "content",
          robotsAttendu(route.cle),
        );
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
          "href",
          new RegExp(`${route.chemin}$`),
        );

        await pageStable(page, "faq.css");

        const deborde = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
        );
        expect(deborde).toBe(false);

        // Texte courant : jamais sous 16 px (hors décors masqués).
        const petits = await page.evaluate(() => {
          const trop: string[] = [];
          for (const el of document.querySelectorAll<HTMLElement>(
            ".p27 :is(p,li,a,span,b,summary,small)",
          )) {
            if (!el.childNodes.length || !el.offsetParent) continue;
            const aTexte = [...el.childNodes].some(
              (n) => n.nodeType === 3 && (n.textContent ?? "").trim().length > 0,
            );
            if (!aTexte) continue;
            const px = parseFloat(getComputedStyle(el).fontSize);
            if (px < 16) trop.push(`${el.tagName}.${el.className} ${px}px`);
          }
          return trop.slice(0, 5);
        });
        expect(petits).toEqual([]);

        // Images : aucune déformée (ratio affiché = ratio naturel, à 2 % près).
        const deformees = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLImageElement>(".p27 img")]
            .filter((i) => i.naturalWidth > 0 && getComputedStyle(i).objectFit !== "cover")
            .filter((i) => {
              const b = i.getBoundingClientRect();
              if (b.width === 0) return false;
              return Math.abs(b.width / b.height - i.naturalWidth / i.naturalHeight) > 0.02;
            })
            .map((i) => i.getAttribute("src")),
        );
        expect(deformees).toEqual([]);

        // Aucun élément visible ne dépasse la largeur de l'écran (hors défilement horizontal voulu).
        const debordants = await page.evaluate(() => {
          const w = document.documentElement.clientWidth;
          return (
            [...document.querySelectorAll<HTMLElement>(".p27 *")]
              // `.fq-mcar` (carrousels « À retenir », chiffres, étapes, « Ne pas confondre ») et `.fq-offres` (puces des offres
              // du hub) défilent à l'horizontale au téléphone, voulu par la maquette ; la page, elle, ne déborde pas (contrôlé plus haut).
              .filter(
                (e) =>
                  !e.closest(
                    ".fq-frise, .fq-art, .fq-ge, .fq-dep, .fq-autres, .fq-mcar, .fq-offres",
                  ),
              )
              .filter((e) => {
                const b = e.getBoundingClientRect();
                return b.width > 0 && (b.right > w + 1 || b.left < -1);
              })
              .slice(0, 5)
              .map((e) => `${e.tagName}.${e.className}`)
          );
        });
        expect(debordants).toEqual([]);

        // La feuille de la page est réellement chargée.
        const feuille = await feuilleAppliquee(page, "faq.css");
        expect(feuille).toBe(true);

        // Cibles tactiles ≥ 44 px au téléphone.
        if (largeur < 600) {
          const minces = await page.evaluate(() =>
            [...document.querySelectorAll<HTMLElement>(".p27 a, .p27 summary")]
              .filter((e) => e.offsetParent)
              .filter((e) => {
                const b = e.getBoundingClientRect();
                const enLigne = getComputedStyle(e).display === "inline" && e.tagName === "A";
                return !enLigne && b.height > 0 && b.height < 43.5;
              })
              .slice(0, 5)
              .map(
                (e) =>
                  `${e.tagName}.${e.className} ${Math.round(e.getBoundingClientRect().height)}px`,
              ),
          );
          expect(minces).toEqual([]);
        }

        await axeSansErreur(page);

        // Les liens ne dépendent pas de la largeur : contrôle une seule fois, à la première.
        if (largeur === LARGEURS[0].largeur) await verifierLiensDuMain(page);
        expect(erreurs).toEqual([]);
      });
    }

  test("hub : « Réserver un appel » mène à /fr/appel avec l'origine, sans rien réserver", async ({
    page,
  }) => {
    await activerApercu(page);
    await page.goto("/fr/faq");
    // Le bouton du bloc final de la FAQ porte la classe `fq-btn` (BoutonAppel classe="fq-btn"), plus `p27-btn`.
    const href = await page.locator("#appel-final a.fq-btn").first().getAttribute("href");
    expect(href).toBe("/fr/appel?depuis=faq-fin");
    await eteindreApercu(page);
  });
});
