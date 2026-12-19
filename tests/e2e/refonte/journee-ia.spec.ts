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
 * La Journée IA v2027 : aperçu admin (cookie d'aperçu, projet `chromium` seulement : cookie `Secure`).
 * Aperçu éteint : aucune trace de la nouvelle version. Aucune réservation, aucun formulaire envoyé.
 */
test.describe("Journée IA v2027, aperçu éteint", () => {
  test("le public reçoit l'ancienne page : aucun marqueur ni feuille de la refonte", async ({
    page,
  }) => {
    const r = await page.goto("/fr/journee-ia");
    expect(r?.ok()).toBe(true);
    const html = await page.content();
    expect(html).not.toContain('data-refonte="2027"');
    expect(html).not.toContain("/refonte/pages/journee-ia.css");
    expect(html).not.toContain("/refonte/socle-2027.css");
  });
});

test.describe("Journée IA v2027, aperçu allumé", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "cookie d'aperçu Secure : chromium");

  for (const largeur of [390, 1440] as const) {
    test(`${largeur} px : H1, noindex, 0 erreur console, axe, liens, pas de débordement`, async ({
      page,
    }) => {
      const erreurs: string[] = [];
      page.on("pageerror", (e) => erreurs.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text()))
          erreurs.push(m.text());
      });

      await activerApercu(page);
      await page.setViewportSize({ width: largeur, height: largeur === 390 ? 844 : 900 });
      const r = await page.goto("/fr/journee-ia");
      expect(r?.ok()).toBe(true);

      await expect(page.locator('[data-refonte="2027"][data-page="journee-ia"]')).toHaveCount(1);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1")).toContainText("Journée IA");
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        /\/fr\/journee-ia$/,
      );

      // Aucun débordement horizontal.
      const deborde = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(deborde).toBe(false);

      // Texte courant : jamais sous 16 px (appuis de la maquette : 14 px au moins, cf. `textesTropPetits`).
      expect(await textesTropPetits(page)).toEqual([]);

      // Images : aucune déformée (ratio affiché = ratio naturel, à 2 % près ; « cover » et SVG exclus).
      expect(await imagesDeformees(page)).toEqual([]);

      // La feuille de la page est réellement chargée (une 404 sur le CSS passerait sinon inaperçue).
      const feuille = await page.evaluate(() =>
        [...document.styleSheets].some(
          (s) => (s.href ?? "").includes("journee-ia.css") && s.cssRules.length > 0,
        ),
      );
      expect(feuille).toBe(true);

      await axeSansErreur(page);

      // Chaque lien interne de <main> répond (200 ou redirection suivie).
      // Les liens ne dépendent pas de la largeur : contrôle une seule fois, à la première.
      if (largeur === 390) await verifierLiensDuMain(page);
      expect(erreurs).toEqual([]);
    });
  }

  test("« Réserver un appel » mène à /fr/appel avec l'origine, sans rien réserver", async ({
    page,
  }) => {
    await activerApercu(page);
    await page.goto("/fr/journee-ia");
    const href = await page.locator('main a[href^="/fr/appel"]').first().getAttribute("href");
    expect(href).toBe("/fr/appel?depuis=journee-ia-heros");
    await eteindreApercu(page);
  });
});
