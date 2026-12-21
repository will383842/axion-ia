import { test, expect } from "@playwright/test";
import {
  activerApercu,
  axeSansErreur,
  eteindreApercu,
  liensDuMain,
  pageAllumee,
  pageStable,
  robotsAttendu,
} from "./outils";

/**
 * Famille Blog (v2027), en aperçu admin (projet chromium).
 * Aperçu éteint : aucune trace de la refonte. Aperçu allumé : H1, robots, 0 erreur console, axe sans erreur grave,
 * liens de <main> en 200, texte ≥ 16 px, cibles ≥ 44 px, rien qui déborde ni image déformée, aux largeurs 390, 768 et 1440.
 * Les facettes (secteur, taille, besoin) répondent 404 tant que les articles de fichier sont vides : non testées en navigateur.
 * L'article testé est le premier de la page 1 du hub (la base d'essai en fournit au moins un, sinon le test s'ignore).
 */
const PAGES = [
  { chemin: "/fr/blog", cle: "blog", h1: "Le blog de l’IA en entreprise" },
  {
    chemin: "/fr/blog/categorie/blog-implementations-ia",
    cle: "blog-rubrique",
    h1: "Gagner du temps avec l’IA : les articles pratiques",
  },
] as const;
const LARGEURS = [390, 768, 1440] as const;

async function verifier(page: import("@playwright/test").Page, largeur: number) {
  const erreurs: string[] = [];
  page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
  await page.setViewportSize({ width: largeur, height: 900 });
  return erreurs;
}

async function controlesCommuns(
  page: import("@playwright/test").Page,
  largeur: number,
  cle: string,
) {
  await expect(page.locator("[data-refonte='2027']")).toHaveCount(1);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("meta[name='robots']")).toHaveAttribute(
    "content",
    robotsAttendu(cle, { dependDesDonnees: cle !== "blog" }),
  );

  const debord = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(debord).toBeLessThanOrEqual(0);

  // Texte ≥ 16 px (hors icônes).
  const petits = await page.evaluate(() =>
    [...document.querySelectorAll(".p27 *")]
      .filter((el) =>
        [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? "").trim()),
      )
      .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 15.99)
      .map((el) => el.tagName + "." + el.className)
      .slice(0, 5),
  );
  expect(petits).toEqual([]);

  // Images : affichées à leur proportion (jamais déformées). Une image en
  // `object-fit: cover` est recadrée, pas étirée : la maquette recadre la
  // photo d'article en 2/1 dès 768 px (cadre ≠ proportion du fichier 16/9).
  const deformees = await page.evaluate(() =>
    [...document.querySelectorAll(".p27 img")]
      .filter((i) => {
        const im = i as HTMLImageElement;
        const b = im.getBoundingClientRect();
        if (!im.complete || !im.naturalWidth || b.width === 0) return false;
        if (getComputedStyle(im).objectFit === "cover") return false;
        return Math.abs(b.width / b.height - im.naturalWidth / im.naturalHeight) > 0.12;
      })
      .map((i) => (i as HTMLImageElement).src)
      .slice(0, 5),
  );
  expect(deformees).toEqual([]);

  if (largeur === 390) {
    const basses = await page.evaluate(() =>
      [...document.querySelectorAll(".p27 .p27-btn, .p27 summary, .p27 .bl-chip, .p27 .bl-lien")]
        .filter((a) => {
          const b = a.getBoundingClientRect();
          return b.width > 0 && b.height > 0 && b.height < 43.5;
        })
        .map((a) => (a.textContent ?? "").trim().slice(0, 30))
        .slice(0, 5),
    );
    expect(basses).toEqual([]);
  }
  await axeSansErreur(page);
}

test.describe("aperçu éteint", () => {
  for (const p of PAGES) {
    test(
      pageAllumee(p.cle)
        ? `${p.chemin} : le public reçoit la nouvelle page : marqueur, feuille, index,follow`
        : `${p.chemin} : ancienne version, aucun marqueur 2027`,
      async ({ page }) => {
        await page.goto(p.chemin);
        const html = await page.content();
        if (pageAllumee(p.cle)) {
          expect(html).toContain('data-refonte="2027"');
          expect(html).toContain(`data-page="${p.cle}"`);
          expect(html).toContain("/refonte/pages/blog.css");
          await expect(page.locator("meta[name='robots']")).toHaveAttribute(
            "content",
            robotsAttendu(p.cle, { dependDesDonnees: p.cle !== "blog" }),
          );
        } else {
          expect(html).not.toContain('data-refonte="2027"');
          expect(html).not.toContain("/refonte/pages/blog.css");
        }
      },
    );
  }
});

test.describe("aperçu allumé", () => {
  test.beforeEach(async ({ page }) => {
    await activerApercu(page);
  });
  test.afterEach(async ({ page }) => {
    await eteindreApercu(page);
  });

  for (const p of PAGES) {
    for (const largeur of LARGEURS) {
      test(`${p.chemin} à ${largeur} px`, async ({ page }) => {
        const erreurs = await verifier(page, largeur);
        const r = await page.goto(p.chemin);
        expect(r?.ok()).toBe(true);
        await expect(page.locator("h1")).toHaveText(p.h1);
        await pageStable(page, "blog.css");
        await controlesCommuns(page, largeur, p.cle);
        expect(erreurs).toEqual([]);
      });
    }

    test(`${p.chemin} : chaque lien de <main> répond (200 ou redirection)`, async ({
      page,
      request,
    }) => {
      await page.goto(p.chemin);
      for (const href of await liensDuMain(page)) {
        const r = await request.get(href, { maxRedirects: 5 });
        expect(r.ok(), href).toBe(true);
      }
    });
  }

  for (const largeur of LARGEURS) {
    test(`premier article du hub à ${largeur} px`, async ({ page }) => {
      const erreurs = await verifier(page, largeur);
      await page.goto("/fr/blog");
      const lien = page.locator("main h3 a[href^='/fr/blog/']").first();
      test.skip((await lien.count()) === 0, "aucun article dans la base d'essai");
      const href = (await lien.getAttribute("href")) ?? "";
      const r = await page.goto(href);
      expect(r?.ok()).toBe(true);
      await expect(page.locator("[data-page='blog-article']")).toHaveCount(1);
      await pageStable(page, "blog.css");
      await controlesCommuns(page, largeur, "blog-article");
      expect(erreurs).toEqual([]);
    });
  }
});
