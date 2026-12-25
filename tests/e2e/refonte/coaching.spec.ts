import { test, expect } from "@playwright/test";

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

      await exigerForme(page);

      // La feuille de la page est réellement chargée (réponse 200) ET appliquée (style calculé du héros).
      // (feuille de page écrite dans le HTML : `<style data-feuille>` ; repli `<link>` accepté)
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

  test("« Réserver un appel » mène à /fr/appel (lien nu, origine dans l'événement), sans rien réserver", async ({
    page,
  }) => {
    await activerApercu(page);
    await page.goto("/fr/un-a-un");
    // H10 : lien nu ; l'emplacement part dans l'événement Plausible « Appel clic » (classe du lien).
    const bouton = page.locator("a.p27-btn").first();
    await expect(bouton).toHaveAttribute("href", "/fr/appel");
    await expect(bouton).toHaveClass(new RegExp(`plausible-event-depuis=coaching-heros(\\s|$)`));
    await eteindreApercu(page);
  });
});
