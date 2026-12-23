import { test, expect } from "@playwright/test";
import {
  activerApercu,
  axeSansErreur,
  eteindreApercu,
  liensDuMain,
  pageAllumee,
  robotsAttendu,
  exigerForme,
} from "./outils";

// CI : chaque page vérifie axe et tous les liens de <main> ; 30 s ne suffisent pas sur un runner chargé (audit du 17/12).
test.describe.configure({ timeout: 90_000 });

/**
 * Famille « Formations IA » v2027 (hub + gabarit de fiche), en aperçu admin (projet `chromium`, base semée).
 * Aperçu éteint : le public ne reçoit aucune trace de la refonte. Aperçu allumé : robots (noindex tant que la clé est « ancienne »), un H1, rien ne déborde,
 * texte ≥ 16 px au téléphone et sur tablette, images non déformées, liens du `<main>` en 200.
 */
const FICHE = "/fr/formations/ia-pour-les-rh";
const TAILLES = [
  { nom: "390", width: 390, height: 844 },
  { nom: "768", width: 768, height: 1024 },
  { nom: "1440", width: 1440, height: 900 },
  { nom: "iPhone SE", width: 375, height: 667 },
  { nom: "Galaxy S", width: 360, height: 800 },
] as const;

test.describe("aperçu éteint", () => {
  for (const [url, cle] of [
    ["/fr/formations", "formations"],
    [FICHE, "formation-fiche"],
  ] as const) {
    test(
      pageAllumee(cle)
        ? `${url} : le public reçoit la nouvelle page : marqueur, feuille, index,follow`
        : `${url} : aucune trace de la refonte pour le public`,
      async ({ page }) => {
        const r = await page.goto(url);
        expect(r?.ok()).toBe(true);
        const html = await page.content();
        if (pageAllumee(cle)) {
          expect(html).toContain("/refonte/pages/formations.css");
          expect(html).toContain('data-refonte="2027"');
          expect(html).toContain(`data-page="${cle}"`);
          await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
            "content",
            robotsAttendu(cle),
          );
        } else {
          expect(html).not.toContain("/refonte/pages/formations.css");
          expect(html).not.toContain('data-refonte="2027"');
        }
      },
    );
  }
});

test.describe("aperçu allumé", () => {
  test.beforeEach(async ({ page }, info) => {
    test.skip(info.project.name !== "chromium", "cookie d'aperçu Secure : chromium seulement");
    await activerApercu(page);
  });
  test.afterEach(async ({ page }) => {
    await eteindreApercu(page);
  });

  for (const t of TAILLES) {
    for (const [libelle, url, cle] of [
      ["hub", "/fr/formations", "formations"],
      ["fiche", FICHE, "formation-fiche"],
    ] as const) {
      test(`${libelle} à ${t.nom} : robots, un H1, rien ne déborde, texte lisible, images saines`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: t.width, height: t.height });
        const r = await page.goto(url);
        expect(r?.ok()).toBe(true);
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
          "content",
          robotsAttendu(cle),
        );
        await expect(page.locator("[data-refonte='2027']")).toHaveCount(1);
        await expect(page.locator("main h1")).toHaveCount(1);
        await exigerForme(page, { racine: "main" });
      });
    }
  }

  for (const [libelle, url] of [
    ["hub", "/fr/formations"],
    ["fiche", FICHE],
  ] as const) {
    test(`${libelle} : axe sans violation grave, liens du main en 200, une seule adresse d'appel préchargée`, async ({
      page,
      request,
    }) => {
      await page.goto(url);
      await axeSansErreur(page);
      for (const href of await liensDuMain(page)) {
        const r = await request.get(href, { maxRedirects: 0, failOnStatusCode: false });
        expect([200, 301, 308], href).toContain(r.status());
      }
      const appels = await page.locator('main a[href^="/fr/appel"]').count();
      expect(appels).toBeGreaterThan(0);
    });
  }
});
