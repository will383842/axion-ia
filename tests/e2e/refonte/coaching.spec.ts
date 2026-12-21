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

// CI : chaque page vérifie axe et tous les liens de <main> ; 30 s ne suffisent pas sur un runner chargé (audit du 17/12).
test.describe.configure({ timeout: 90_000 });

/**
 * Le Coaching IA v2027 : aperçu admin (cookie d'aperçu, projet `chromium` seulement : cookie `Secure`).
 * Aperçu éteint : aucune trace de la nouvelle version. Aucune réservation, aucun formulaire envoyé.
 * Largeurs : 390, 768, 1440 + petits écrans (iPhone SE 375, Galaxy S 360).
 */
test.describe("Coaching IA v2027, aperçu éteint", () => {
  test(
    pageAllumee("coaching")
      ? "le public reçoit la nouvelle page : marqueur, feuille, index,follow"
      : "le public reçoit l'ancienne page : aucun marqueur ni feuille de la refonte",
    async ({ page }) => {
      const r = await page.goto("/fr/un-a-un");
      expect(r?.ok()).toBe(true);
      const html = await page.content();
      if (pageAllumee("coaching")) {
        expect(html).toContain('data-page="coaching"');
        expect(html).toContain("/refonte/pages/coaching.css");
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
          "content",
          robotsAttendu("coaching"),
        );
      } else {
        expect(html).not.toContain('data-refonte="2027"');
        expect(html).not.toContain("/refonte/pages/coaching.css");
        // Une balise `preload` peut apparaître après hydratation (préchargement des liens vers les pages allumées) : seule une feuille APPLIQUÉE compte.
        expect(html).not.toMatch(/<link[^>]*rel="stylesheet"[^>]*socle-2027\.css/);
        expect(html).not.toMatch(/<style[^>]*data-href="[^"]*socle-2027\.css/);
      }
    },
  );
});

const LARGEURS = [
  { nom: "Galaxy S", largeur: 360, hauteur: 780 },
  { nom: "iPhone SE", largeur: 375, hauteur: 667 },
  { nom: "390", largeur: 390, hauteur: 844 },
  { nom: "768", largeur: 768, hauteur: 1024 },
  { nom: "1440", largeur: 1440, hauteur: 900 },
] as const;

test.describe("Coaching IA v2027, aperçu allumé", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "cookie d'aperçu Secure : chromium");

  for (const { nom, largeur, hauteur } of LARGEURS) {
    test(`${nom} (${largeur} px) : H1, robots, 0 erreur console, axe, liens, rien ne déborde, images non déformées`, async ({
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
      const r = await page.goto("/fr/un-a-un");
      expect(r?.ok()).toBe(true);

      await expect(page.locator('[data-refonte="2027"][data-page="coaching"]')).toHaveCount(1);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1")).toContainText("Coaching IA");
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        "content",
        robotsAttendu("coaching"),
      );
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/fr\/un-a-un$/);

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

      // Aucun élément visible ne dépasse la largeur de l'écran. Seule exception : le contenu d'un défilement horizontal
      // voulu (`overflow-x: auto|scroll`, ex. les quatre temps en cartes sur téléphone, `.cch-etapes`) dont le conteneur,
      // lui, tient dans l'écran. Le conteneur est donc contrôlé comme tout élément : s'il déborde, c'est un échec.
      const debordants = await page.evaluate(() => {
        const w = document.documentElement.clientWidth;
        const dansDefilementContenu = (e: HTMLElement) => {
          for (let a = e.parentElement; a; a = a.parentElement) {
            const ox = getComputedStyle(a).overflowX;
            if (ox !== "auto" && ox !== "scroll") continue;
            const r = a.getBoundingClientRect();
            return r.right <= w + 1 && r.left >= -1;
          }
          return false;
        };
        return [...document.querySelectorAll<HTMLElement>(".p27 *")]
          .filter((e) => !dansDefilementContenu(e))
          .filter((e) => {
            const b = e.getBoundingClientRect();
            return b.width > 0 && (b.right > w + 1 || b.left < -1);
          })
          .slice(0, 5)
          .map((e) => `${e.tagName}.${e.className}`);
      });
      expect(debordants).toEqual([]);

      // La feuille de la page est réellement chargée (réponse 200) ET appliquée (style calculé du héros).
      // (feuille écrite dans le HTML depuis VITESSE : `<style data-href>` ; repli `<link>` accepté)
      expect(await feuilleAppliquee(page, "coaching.css")).toBe(true);
      const grille = await page.evaluate(
        () => getComputedStyle(document.querySelector(".cch-hero-in")!).display,
      );
      expect(grille).toBe("grid");

      // Cibles tactiles ≥ 44 px au téléphone.
      if (largeur < 600) {
        const minces = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>(".p27 a, .p27 summary")]
            .filter((e) => e.offsetParent && !e.closest(".cch-qs details:not([open]) .cch-rep"))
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

  test("« Réserver un appel » mène à /fr/appel avec l'origine, sans rien réserver", async ({
    page,
  }) => {
    await activerApercu(page);
    await page.goto("/fr/un-a-un");
    const href = await page.locator("a.p27-btn").first().getAttribute("href");
    expect(href).toBe("/fr/appel?depuis=coaching-heros");
    await eteindreApercu(page);
  });
});
