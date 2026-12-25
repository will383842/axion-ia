import { test, expect, devices, type Page } from "@playwright/test";

import {
  activerApercu,
  axeSansErreur,
  eteindreApercu,
  verifierLiensDuMain,
  feuilleAppliquee,
  pageAllumee,
  robotsAttendu,
  exigerForme,
} from "./outils";

/**
 * Sites web IA v2027 (hub + gabarit des 13 pages) : aperçu admin (cookie d'aperçu, projet `chromium` seulement :
 * cookie `Secure`). Aperçu éteint : aucune trace de la nouvelle version. Aucune réservation, aucun formulaire envoyé.
 * Largeurs 390, 768, 1440 + iPhone SE et Galaxy S (viewport, agent et densité de l'appareil, moteur Chromium).
 */
const PAGES = [
  { chemin: "/fr/sites-web-augmentes", cle: "sites-web", h1: "votre site répond à vos clients" },
  { chemin: "/fr/sites-web-augmentes/wordpress", cle: "sites-web-gabarit", h1: "WordPress" },
  { chemin: "/fr/sites-web-augmentes/chatbot-rag", cle: "sites-web-gabarit", h1: "documents" },
  {
    chemin: "/fr/sites-web-augmentes/plateforme-native",
    cle: "sites-web-gabarit",
    h1: "sur mesure",
  },
] as const;

const { defaultBrowserType: _a, ...iphoneSE } = devices["iPhone SE"];
const { defaultBrowserType: _b, ...galaxyS } = devices["Galaxy S9+"];

async function verifier(page: Page, p: (typeof PAGES)[number]) {
  const erreurs: string[] = [];
  page.on("pageerror", (e) => erreurs.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text()))
      erreurs.push(m.text());
  });

  const r = await page.goto(p.chemin);
  expect(r?.ok()).toBe(true);

  await expect(page.locator(`[data-refonte="2027"][data-page="${p.cle}"]`)).toHaveCount(1);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("h1")).toContainText(p.h1);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    robotsAttendu(p.cle),
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    new RegExp(`${p.chemin}$`),
  );

  await exigerForme(page);

  // La feuille de la famille est réellement chargée.
  const feuille = await feuilleAppliquee(page, "sites-web.css");
  expect(feuille).toBe(true);

  await axeSansErreur(page);
  expect(erreurs).toEqual([]);
}

test.describe("Sites web IA v2027, aperçu éteint", () => {
  for (const p of PAGES) {
    test(
      pageAllumee(p.cle)
        ? `${p.chemin} : le public reçoit la nouvelle page : marqueur, feuille, index,follow`
        : `${p.chemin} : le public reçoit l'ancienne page`,
      async ({ page }) => {
        const r = await page.goto(p.chemin);
        expect(r?.ok()).toBe(true);
        const html = await page.content();
        if (pageAllumee(p.cle)) {
          expect(html).toContain('data-refonte="2027"');
          expect(html).toContain(`data-page="${p.cle}"`);
          expect(html).toContain("/refonte/pages/sites-web.css");
          await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
            "content",
            robotsAttendu(p.cle),
          );
        } else {
          expect(html).not.toContain('data-refonte="2027"');
          expect(html).not.toContain("/refonte/pages/sites-web.css");
          // Une balise `preload` peut apparaître après hydratation (préchargement des liens vers les pages allumées) : seule une feuille APPLIQUÉE compte.
          expect(html).not.toMatch(/<link[^>]*rel="stylesheet"[^>]*socle-2027\.css/);
          expect(html).not.toMatch(/<style[^>]*data-href="[^"]*socle-2027\.css/);
        }
      },
    );
  }
});

test.describe("Sites web IA v2027, aperçu allumé", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "cookie d'aperçu Secure : chromium");

  for (const largeur of [390, 768, 1440] as const) {
    for (const p of PAGES) {
      test(`${p.chemin} à ${largeur} px : H1, robots, 0 erreur, axe, texte ≥ 16 px, images, débordement`, async ({
        page,
      }) => {
        await activerApercu(page);
        await page.setViewportSize({ width: largeur, height: largeur === 1440 ? 900 : 844 });
        await verifier(page, p);
      });
    }
  }

  test.describe("appareils", () => {
    for (const [nom, profil] of [
      ["iPhone SE", iphoneSE],
      ["Galaxy S9+", galaxyS],
    ] as const) {
      test.describe(nom, () => {
        test.use(profil);
        for (const p of [PAGES[0], PAGES[1]]) {
          test(`${p.chemin}`, async ({ page }) => {
            await activerApercu(page);
            await verifier(page, p);
          });
        }
      });
    }
  });

  test("hub : chaque lien interne de <main> répond, un seul appel à l'action par zone", async ({
    page,
  }) => {
    await activerApercu(page);
    await page.goto("/fr/sites-web-augmentes");
    await verifierLiensDuMain(page);
    // H10 : lien nu ; l'emplacement part dans l'événement Plausible « Appel clic » (classe du lien).
    const bouton = page.locator("main a.btn-p").first();
    await expect(bouton).toHaveAttribute("href", "/fr/appel");
    await expect(bouton).toHaveClass(new RegExp(`plausible-event-depuis=sites-web-heros(\\s|$)`));
    await eteindreApercu(page);
  });
});
