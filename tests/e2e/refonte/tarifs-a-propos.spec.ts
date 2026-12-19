import { test, expect } from "@playwright/test";

import {
  activerApercu,
  axeSansErreur,
  eteindreApercu,
  imagesDeformees,
  textesTropPetits,
  verifierLiensDuMain,
} from "./outils";

// CI : chaque page vérifie axe et tous les liens de <main> ; 30 s ne suffisent pas sur un runner chargé (audit du 17/12).
test.describe.configure({ timeout: 90_000 });

/**
 * Tarifs et À propos v2027 : aperçu admin (cookie d'aperçu, projet `chromium` seulement : cookie `Secure`).
 * Aperçu éteint : aucune trace de la nouvelle version. Aucune réservation, aucun formulaire envoyé.
 * Largeurs : 360 (Galaxy S), 375 (iPhone SE), 390, 768, 1440.
 */
const PAGES = [
  { cle: "tarifs", url: "/fr/tarifs", h1: "Tarifs IA entreprise", feuille: "tarifs.css" },
  {
    cle: "a-propos",
    url: "/fr/a-propos",
    h1: "start-up française de l’IA",
    feuille: "a-propos.css",
  },
] as const;

for (const p of PAGES) {
  test.describe(`${p.cle} v2027, aperçu éteint`, () => {
    test("le public reçoit l'ancienne page : aucun marqueur ni feuille de la refonte", async ({
      page,
    }) => {
      const r = await page.goto(p.url);
      expect(r?.ok()).toBe(true);
      const html = await page.content();
      expect(html).not.toContain(`data-page="${p.cle}"`);
      expect(html).not.toContain(`/refonte/pages/${p.feuille}`);
      expect(html).not.toContain("/refonte/socle-2027.css");
    });
  });

  test.describe(`${p.cle} v2027, aperçu allumé`, () => {
    test.skip(({ browserName }) => browserName !== "chromium", "cookie d'aperçu Secure : chromium");

    for (const [largeur, hauteur] of [
      [360, 800],
      [375, 667],
      [390, 844],
      [768, 1024],
      [1440, 900],
    ] as const) {
      test(`${largeur} px : H1, noindex, 0 erreur console, axe, liens, rien ne déborde`, async ({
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
        const r = await page.goto(p.url);
        expect(r?.ok()).toBe(true);

        await expect(page.locator(`[data-refonte="2027"][data-page="${p.cle}"]`)).toHaveCount(1);
        await expect(page.locator("h1")).toHaveCount(1);
        await expect(page.locator("h1")).toContainText(p.h1);
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
          "href",
          new RegExp(`${p.url}$`),
        );

        const deborde = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
        );
        expect(deborde).toBe(false);

        // Texte courant : jamais sous 16 px (appuis de la maquette : 14 px au moins, cf. `textesTropPetits`).
        expect(await textesTropPetits(page)).toEqual([]);

        // Images non déformées (« cover » et SVG exclus).
        expect(await imagesDeformees(page)).toEqual([]);

        // La feuille de la page est réellement chargée.
        const feuille = await page.evaluate(
          (f) =>
            [...document.styleSheets].some((s) => {
              if (!(s.href ?? "").includes(f)) return false;
              try {
                return s.cssRules.length > 0;
              } catch {
                // Feuille d'une autre origine : illisible, mais bien présente.
                return true;
              }
            }),
          p.feuille,
        );
        expect(feuille).toBe(true);

        // Cibles tactiles : les liens et boutons visibles de <main> font 44 px de haut au moins au téléphone.
        if (largeur < 768) {
          const petitesCibles = await page.evaluate(() =>
            [
              ...document.querySelectorAll<HTMLElement>(
                "main .p27 :is(a.p27-btn, a.btn-p, summary)",
              ),
            ]
              .filter((el) => el.offsetParent)
              .filter((el) => el.getBoundingClientRect().height < 44)
              .map((el) => el.textContent?.trim().slice(0, 30)),
          );
          expect(petitesCibles).toEqual([]);
        }

        await axeSansErreur(page);

        // Les liens ne dépendent pas de la largeur : contrôle une seule fois, à la première.
        if (largeur === 360) await verifierLiensDuMain(page);
        expect(erreurs).toEqual([]);
      });
    }

    test("chaque lien d'appel porte son origine, et aucun montant autre que le prix de la Journée IA et ses seuils", async ({
      page,
    }) => {
      await activerApercu(page);
      await page.goto(p.url);
      const href = await page.locator('main a[href^="/fr/appel"]').first().getAttribute("href");
      expect(href).toBe(`/fr/appel?depuis=${p.cle}-hero`);
      const texte = (await page.locator("main").innerText()).replace(/[\u00a0\u202f]/g, " ");
      const montants = [...texte.matchAll(/\d[\d ]*\s?€/g)].map((m) => m[0].trim());
      for (const m of montants) expect(["1 490 €", "10 000 €"], m).toContain(m);
      expect(texte).not.toMatch(/TTC|1 788|1 690/);
      await eteindreApercu(page);
    });
  });
}
