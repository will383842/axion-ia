/**
 * CLIQUET — la rangée du header doit tenir dans sa BOÎTE DE CONTENU.
 *
 * 🔴 2026-08-21 — les trois seuils de bascule (`--breakpoint-nav`,
 * `--breakpoint-navcta`, `--breakpoint-navair`) avaient été réglés en comparant
 * la largeur de la rangée à celle de l'ÉCRAN, en oubliant les 128 px de
 * rembourrage horizontal. La rangée débordait donc sa boîte de contenu de 50 à
 * 60 px dans les trois bandes, et ne survivait qu'en mangeant son rembourrage :
 * il restait 4 px avant le bord du document à 1440 px.
 *
 * Sur Windows et macOS, ça passait. Sur le Chromium Linux de la CI, dont les
 * chasses diffèrent d'environ 0,8 %, la page débordait de 5 px — sur 90 des 117
 * routes publiques, à chaque exécution.
 *
 * 🔑 Ce test ne mesure pas « est-ce que ça déborde ». Il mesure **combien il
 * reste**. Un contrôle de débordement serait passé au vert avec 4 px de marge,
 * c'est-à-dire à un onglet de navigation près du défaut. On exige une réserve,
 * pas une survie.
 *
 * Un onglet ajouté, un libellé rallongé, une police changée : ce test rougit
 * avant la mise en ligne, en nommant la largeur fautive.
 *
 * 🔑 2026-11-11 — refonte en-tête/pied (maquette validée par Williams) : 4 onglets
 * au lieu de 7, la nav horizontale apparaît à 1280 px (`--breakpoint-nav`) et la
 * tagline à 1366 (`--breakpoint-navair`) ; `--breakpoint-navcta` a disparu. Les
 * largeurs suivent les nouveaux seuils ; la réserve exigée ne change pas.
 * Mesuré sous `next dev` : réserve de 95 px à 1280, 113 px à 1366.
 *
 * 🔑 Groupe 1 de la refonte allumé : TOUTES les pages portent l'en-tête v2027 (`HeaderV2027`, `.nv-hd`).
 * Les mesures visent donc ce DOM : nav horizontale (`.nv-nav`) dès 1024 px (`public/refonte/nav-2027.css`),
 * groupe de droite `.nv-right`, tiroir sous 1024 px. La réserve exigée ne change pas (16 px).
 * Mesuré sur le build de production : réserve de 48 px à 1280 (la plus serrée), 95 px à 1024.
 */

import { test, expect } from "@playwright/test";

/** Réserve minimale exigée entre la fin de la nav et le groupe de CTA. */
const RESERVE_MINIMALE = 16;

/** Première largeur où la nav horizontale remplace le tiroir (`@media (min-width: 1024px)`). */
const SEUIL_NAV = 1024;

/**
 * Largeurs critiques : la première de chaque bande (là où la rangée est la plus
 * serrée, puisqu'un élément vient d'apparaître) et quelques tailles d'écran
 * réelles très répandues.
 */
const LARGEURS = [1024, 1025, 1279, 1280, 1281, 1365, 1366, 1440, 1512, 1536, 1920];

test.describe("@qualiopi-public le header tient dans sa boîte de contenu", () => {
  // Budget de la suite STRICTEMENT supérieur au plus grand délai interne (`goto` à 90 000 ms) :
  // verrouillé par `tests/unit/e2e-harness/delai-interne-sous-le-budget.spec.ts`.
  test.describe.configure({ mode: "serial", timeout: 150_000 });

  test("réserve suffisante à chaque bande de bascule", async ({ page }, info) => {
    test.skip(info.project.name !== "chromium", "Géométrie : un moteur suffit.");
    await page.goto("/fr", { waitUntil: "networkidle", timeout: 90_000 });

    const constats: string[] = [];
    for (const largeur of LARGEURS) {
      await page.setViewportSize({ width: largeur, height: 900 });
      await page.waitForTimeout(250);

      const m = await page.evaluate(() => {
        const droite = document.querySelector(".nv-hd .nv-right");
        const nav = document.querySelector(".nv-hd .nv-nav");
        if (droite === null || nav === null) return null;
        const db = droite.getBoundingClientRect();
        const nb = nav.getBoundingClientRect();
        // Nav masquée (tiroir) : il n'y a rien à mesurer, et confondre « masqué » avec « conforme »
        // est exactement le genre de témoin qui ne garde rien.
        if (nb.width === 0) return { tiroir: true, reserve: 0, debordement: 0 };
        const racine = document.documentElement;
        return {
          tiroir: false,
          reserve: Math.round(db.left - nb.right),
          debordement: racine.scrollWidth - racine.clientWidth,
        };
      });

      if (m === null) {
        constats.push(`${largeur} px : header introuvable`);
        continue;
      }
      if (m.tiroir) {
        constats.push(`${largeur} px : en tiroir — la bande devrait afficher la nav`);
        continue;
      }
      if (m.debordement > 1) {
        constats.push(`${largeur} px : le document déborde de ${m.debordement} px`);
      }
      if (m.reserve < RESERVE_MINIMALE) {
        constats.push(
          `${largeur} px : réserve de ${m.reserve} px seulement ` +
            `(minimum ${RESERVE_MINIMALE}) — la rangée est à un onglet du débordement`,
        );
      }
    }

    expect(
      constats,
      "largeurs où la rangée du header n'a plus de réserve — voir `public/refonte/nav-2027.css`",
    ).toEqual([]);
  });

  test("le tiroir reprend bien la main sous le seuil", async ({ page }, info) => {
    // Contre-témoin : sans lui, masquer la nav à toutes les largeurs rendrait le
    // test ci-dessus vert en n'ayant plus rien à mesurer.
    test.skip(info.project.name !== "chromium", "Géométrie : un moteur suffit.");
    await page.setViewportSize({ width: SEUIL_NAV - 1, height: 900 });
    await page.goto("/fr", { waitUntil: "networkidle", timeout: 90_000 });
    const enTiroir = await page.evaluate(() => {
      const nav = document.querySelector(".nv-hd .nv-nav");
      return nav !== null && nav.getBoundingClientRect().width === 0;
    });
    expect(enTiroir, "sous 1024 px la nav horizontale doit céder la place au tiroir").toBe(true);
  });

  test("sous le seuil : ☰ et « Réserver un appel » visibles, sans débordement", async ({
    page,
  }, info) => {
    // 🔴 2026-10-16 — entre 1280 et 1440 px, l'ancien en-tête n'affichait QUE le logo. Ce test couvre
    // tout ce qui est sous le seuil de la nav, du téléphone au portable 1023 px.
    test.skip(info.project.name !== "chromium", "Géométrie : un moteur suffit.");
    await page.goto("/fr", { waitUntil: "networkidle", timeout: 90_000 });

    const constats: string[] = [];
    for (const largeur of [360, 390, 640, 768, 992, SEUIL_NAV - 1]) {
      await page.setViewportSize({ width: largeur, height: 900 });
      await page.waitForTimeout(250);
      const m = await page.evaluate(() => {
        const visible = (el: Element | null) => {
          if (el === null) return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && r.right <= window.innerWidth;
        };
        // Débordement mesuré sur la RANGÉE du header seule : un débordement du
        // contenu de la page n'est pas l'affaire de ce test.
        const rangee = document.querySelector(".nv-hd .nv-hd-row");
        return {
          debordement: rangee === null ? 0 : rangee.scrollWidth - rangee.clientWidth,
          menu: visible(document.querySelector("header button[aria-label='Ouvrir le menu']")),
          appel: visible(document.querySelector("header [data-cta='header-primary-compact']")),
        };
      });
      if (!m.menu) constats.push(`${largeur} px : bouton ☰ invisible`);
      if (!m.appel) constats.push(`${largeur} px : « Réserver un appel » invisible`);
      if (m.debordement > 1)
        constats.push(`${largeur} px : la rangée déborde de ${m.debordement} px`);
    }
    expect(constats, "largeurs où l'en-tête n'offre plus le menu ou l'appel").toEqual([]);
  });
});
