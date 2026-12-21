import { test, expect, type Page } from "@playwright/test";

import {
  activerApercu,
  axeSansErreur,
  eteindreApercu,
  verifierLiensDuMain,
  feuilleAppliquee,
  pageAllumee,
  pageStable,
  robotsAttendu,
} from "./outils";

// CI : chaque page vérifie axe et tous les liens de <main> ; 30 s ne suffisent pas sur un runner chargé (audit du 17/12).
test.describe.configure({ timeout: 90_000 });

/**
 * Audit IA v2027 (hub, trois niveaux, demande, prix) : aperçu admin (cookie d'aperçu, projet `chromium` seulement :
 * cookie `Secure`). Aperçu éteint : aucune trace de la nouvelle version. Aucun formulaire envoyé, aucune réservation.
 */
const PAGES = [
  { chemin: "/fr/audit", cle: "audit", h1: "Audit IA en entreprise" },
  { chemin: "/fr/audit/cible", cle: "audit-niveau", h1: "Audit IA d’un service" },
  { chemin: "/fr/audit/strategique-pme", cle: "audit-niveau", h1: "Audit stratégique IA" },
  { chemin: "/fr/audit/strategique-eti", cle: "audit-niveau", h1: "ETI et grands groupes" },
  { chemin: "/fr/audit/demande", cle: "audit-demande", h1: "dites-nous ce que vous voulez gagner" },
  { chemin: "/fr/prix-audit-ia", cle: "prix-audit-ia", h1: "Combien coûte un audit IA" },
] as const;

/** Largeurs : 390, 768, 1440, plus iPhone SE (375) et Galaxy S (360). */
const LARGEURS = [
  { l: 360, h: 740 },
  { l: 375, h: 667 },
  { l: 390, h: 844 },
  { l: 768, h: 1024 },
  { l: 1440, h: 900 },
] as const;

async function controles(page: Page) {
  const deborde = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(deborde).toBe(false);

  const petits = await page.evaluate(() => {
    const trop: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(
      ".p27 :is(p,li,a,span,b,summary,small,dd,dt,i)",
    )) {
      // Maquette du 19/12 : étiquettes à 14-15 px à l'ordinateur (le téléphone passe à 16 px).
      // Le formulaire de demande est le composant EXISTANT (non modifié par cette PR) : ses aides à 12-15 px sont
      // un écart connu, noté dans la PR, hors de ce contrôle.
      if (!el.offsetParent || el.closest("form, .au-carte")) continue;
      const aTexte = [...el.childNodes].some(
        (n) => n.nodeType === 3 && (n.textContent ?? "").trim().length > 0,
      );
      if (!aTexte) continue;
      const px = parseFloat(getComputedStyle(el).fontSize);
      if (px < 14) trop.push(`${el.tagName}.${el.className} ${px}px`);
    }
    return trop.slice(0, 5);
  });
  expect(petits).toEqual([]);

  const deformees = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLImageElement>(".p27 img")]
      .filter(
        (i) =>
          i.naturalWidth > 0 &&
          getComputedStyle(i).objectFit !== "cover" &&
          !i.classList.contains("fen"),
      )
      .filter((i) => {
        const r = i.getBoundingClientRect();
        return (
          r.width > 0 && Math.abs(r.width / r.height - i.naturalWidth / i.naturalHeight) > 0.02
        );
      })
      .map((i) => i.getAttribute("src")),
  );
  expect(deformees).toEqual([]);
}

test.describe("Audit IA v2027, aperçu éteint", () => {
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
          expect(html).toContain(`data-page="${p.cle}"`);
          expect(html).toContain("/refonte/pages/audit.css");
          await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
            "content",
            robotsAttendu(p.cle),
          );
        } else {
          expect(html).not.toContain('data-refonte="2027"');
          expect(html).not.toContain("/refonte/pages/audit.css");
          // Une balise `preload` peut apparaître après hydratation (préchargement des liens vers les pages allumées) : seule une feuille APPLIQUÉE compte.
          expect(html).not.toMatch(/<link[^>]*rel="stylesheet"[^>]*socle-2027\.css/);
          expect(html).not.toMatch(/<style[^>]*data-href="[^"]*socle-2027\.css/);
        }
      },
    );
  }

  test("/fr/audit/tpe-1-jour renvoie toujours vers /fr/journee-ia", async ({ page }) => {
    const r = await page.goto("/fr/audit/tpe-1-jour");
    expect(r?.ok()).toBe(true);
    expect(page.url()).toContain("/fr/journee-ia");
  });
});

test.describe("Audit IA v2027, aperçu allumé", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "cookie d'aperçu Secure : chromium");

  for (const p of PAGES) {
    for (const { l, h } of LARGEURS) {
      test(`${p.chemin} à ${l} px : H1, robots, 0 erreur console, pas de débordement, texte ≥ 14 px`, async ({
        page,
      }) => {
        const erreurs: string[] = [];
        page.on("pageerror", (e) => erreurs.push(e.message));
        page.on("console", (m) => {
          if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text()))
            erreurs.push(m.text());
        });

        await activerApercu(page);
        await page.setViewportSize({ width: l, height: h });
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
        await pageStable(page, "/audit.css");
        await controles(page);

        // La feuille de la page est réellement chargée (une 404 sur le CSS passerait sinon inaperçue).
        const feuille = await feuilleAppliquee(page, "/audit.css");
        expect(feuille).toBe(true);

        if (l === 390 || l === 1440) {
          await axeSansErreur(page);
          // Les liens ne dépendent pas de la largeur : contrôle une seule fois (390).
          if (l === 390) await verifierLiensDuMain(page);
        }
        expect(erreurs).toEqual([]);
      });
    }
  }

  test("la demande garde le formulaire existant (champs de l'ancienne page) ; rien n'est envoyé", async ({
    page,
  }) => {
    await activerApercu(page);
    await page.goto("/fr/audit/demande");
    await expect(page.locator("form")).toHaveCount(1);
    await expect(page.locator("form input, form select, form textarea").first()).toBeVisible();
    await eteindreApercu(page);
  });

  test("« Réserver un appel » mène à /fr/appel avec l'origine, sans rien réserver", async ({
    page,
  }) => {
    await activerApercu(page);
    await page.goto("/fr/audit");
    const href = await page.locator("main a.btn-p").first().getAttribute("href");
    expect(href).toBe("/fr/appel?depuis=audit-hero");
    await eteindreApercu(page);
  });
});
