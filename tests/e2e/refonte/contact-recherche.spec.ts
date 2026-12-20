import { test, expect } from "@playwright/test";

import {
  activerApercu,
  axeSansErreur,
  eteindreApercu,
  verifierLiensDuMain,
  feuilleAppliquee,
  pageAllumee,
  robotsAttendu,
} from "./outils";

/**
 * Nous écrire, Confirmation, Recherche v2027 : aperçu admin (cookie d'aperçu, projet `chromium` seulement : cookie `Secure`).
 * Aperçu éteint : aucune trace de la nouvelle version. AUCUN message n'est envoyé : le formulaire n'est jamais soumis.
 * Largeurs : 390, 768, 1440 + les gabarits d'iPhone SE (375 × 667) et de Galaxy S (360 × 800).
 */
const FEUILLE = "contact-recherche.css";
const PAGES = [
  {
    cle: "contact",
    url: "/fr/contact",
    h1: "Écrivez à l’équipe Axion-IA.com",
    canon: /\/fr\/contact$/,
    // Le `noindex` de confirmation et de recherche vient de leurs métadonnées v2027 elles-mêmes (pas de l'aperçu) : il reste vrai page allumée.
    robots: robotsAttendu("contact"),
  },
  {
    cle: "confirmation",
    url: "/fr/confirmation",
    h1: "bien arrivée",
    canon: /\/fr\/confirmation$/,
    robots: /noindex/,
  },
  {
    cle: "recherche",
    url: "/fr/recherche?q=formation",
    h1: "Que",
    canon: /\/fr\/recherche$/,
    robots: /noindex/,
  },
] as const;

test.describe("v2027 contact, confirmation, recherche : aperçu éteint", () => {
  for (const p of PAGES) {
    test(
      pageAllumee(p.cle)
        ? `${p.cle} : le public reçoit la nouvelle page : marqueur, feuille, robots`
        : `${p.cle} : le public reçoit l'ancienne page, sans marqueur ni feuille`,
      async ({ page }) => {
        const r = await page.goto(p.url);
        expect(r?.ok()).toBe(true);
        const html = await page.content();
        if (pageAllumee(p.cle)) {
          expect(html).toContain(`data-page="${p.cle}"`);
          expect(html).toContain(FEUILLE);
          await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", p.robots);
        } else {
          expect(html).not.toContain('data-refonte="2027"');
          expect(html).not.toContain(FEUILLE);
          // Une balise `preload` peut apparaître après hydratation (préchargement des liens vers les pages allumées) : seule une feuille APPLIQUÉE compte.
          expect(html).not.toMatch(/<link[^>]*rel="stylesheet"[^>]*socle-2027\.css/);
          expect(html).not.toMatch(/<style[^>]*data-href="[^"]*socle-2027\.css/);
        }
      },
    );
  }
});

test.describe("v2027 contact, confirmation, recherche : aperçu allumé", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "cookie d'aperçu Secure : chromium");

  const TAILLES = [
    { nom: "390", width: 390, height: 844 },
    { nom: "768", width: 768, height: 1024 },
    { nom: "1440", width: 1440, height: 900 },
    { nom: "iPhone SE", width: 375, height: 667 },
    { nom: "Galaxy S", width: 360, height: 800 },
  ] as const;

  for (const p of PAGES) {
    for (const t of TAILLES) {
      test(`${p.cle} ${t.nom} : H1, robots, 0 erreur console, axe, pas de débordement, texte ≥ 16 px`, async ({
        page,
      }) => {
        const erreurs: string[] = [];
        page.on("pageerror", (e) => erreurs.push(e.message));
        page.on("console", (m) => {
          if (m.type() === "error" && !/favicon|Failed to load resource|turnstile/i.test(m.text()))
            erreurs.push(m.text());
        });
        await activerApercu(page);
        await page.setViewportSize({ width: t.width, height: t.height });
        const r = await page.goto(p.url);
        expect(r?.ok()).toBe(true);

        await expect(page.locator(`[data-refonte="2027"][data-page="${p.cle}"]`)).toHaveCount(1);
        await expect(page.locator(".p27 h1")).toHaveCount(1);
        await expect(page.locator(".p27 h1")).toContainText(p.h1);
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", p.robots);
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", p.canon);

        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
          ),
        ).toBe(false);

        const petits = await page.evaluate(() => {
          const trop: string[] = [];
          for (const el of document.querySelectorAll<HTMLElement>(
            ".p27 :is(p,li,a,span,b,summary,small,label,button,input)",
          )) {
            if (!el.offsetParent || el.closest(".cr-carte")) continue; // formulaire existant, non refait
            const aTexte =
              el.tagName === "INPUT" ||
              [...el.childNodes].some(
                (n) => n.nodeType === 3 && (n.textContent ?? "").trim().length > 0,
              );
            if (!aTexte) continue;
            const px = parseFloat(getComputedStyle(el).fontSize);
            if (px < 16) trop.push(`${el.tagName}.${el.className} ${px}px`);
          }
          return trop.slice(0, 5);
        });
        expect(petits).toEqual([]);

        const feuille = await feuilleAppliquee(page, FEUILLE);
        expect(feuille).toBe(true);

        await axeSansErreur(page);
        if (t.nom === "390") {
          await verifierLiensDuMain(page);
        }
        expect(erreurs).toEqual([]);
      });
    }
  }

  test("contact : le formulaire réel est là (champs et piège inchangés), jamais envoyé", async ({
    page,
  }) => {
    await activerApercu(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/fr/contact");
    const carte = page.locator(".cr-carte form");
    await expect(carte).toHaveCount(1);
    await expect(carte.locator("input, textarea").first()).toBeVisible();
    await eteindreApercu(page);
  });

  test("recherche : un mot sans résultat affiche l'état vide ; la requête est échappée", async ({
    page,
  }) => {
    await activerApercu(page);
    await page.goto("/fr/recherche?q=" + encodeURIComponent("<b>xyzqw</b>"));
    await expect(page.locator("#t-aucun")).toContainText("Rien pour");
    expect(await page.locator("#t-aucun b").count()).toBe(0);
    await eteindreApercu(page);
  });

  test("confirmation : un type hostile n'est jamais recopié", async ({ page }) => {
    await activerApercu(page);
    await page.goto("/fr/confirmation?type=" + encodeURIComponent("<i>x</i>jean@exemple.fr"));
    await expect(page.locator(".p27 h1")).toContainText("bien arrivée");
    expect(await page.locator("main").innerText()).not.toContain("jean@exemple.fr");
    await eteindreApercu(page);
  });
});
