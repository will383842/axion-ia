import { test, expect } from "@playwright/test";
import {
  activerApercu,
  axeSansErreur,
  eteindreApercu,
  liensDuMain,
  pageAllumee,
  pageStable,
  robotsAttendu,
  exigerForme,
} from "./outils";

/**
 * Famille Glossaire, Ressources, Baromètre (v2027), en aperçu admin (projet chromium).
 * Aperçu éteint : aucune trace de la refonte. Aperçu allumé : H1, robots, 0 erreur console,
 * axe sans erreur grave, liens de <main> en 200, texte ≥ 16 px, rien qui déborde, aux largeurs 390, 768 et 1440.
 */
const PAGES = [
  { chemin: "/fr/glossaire", cle: "glossaire", h1: "Glossaire de l’IA en entreprise" },
  { chemin: "/fr/glossaire/agent", cle: "glossaire-fiche", h1: "Agent IA : définition simple" },
  { chemin: "/fr/ressources", cle: "ressources", h1: "Ressources IA pour décider plus vite" },
  {
    chemin: "/fr/ressources/barometre-ia-tpe-pme-2027",
    cle: "barometre",
    h1: "Baromètre : l’IA dans les TPE et PME françaises",
  },
] as const;
const LARGEURS = [390, 768, 1440] as const;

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
          expect(html).toContain("/refonte/pages/glossaire-ressources.css");
          await expect(page.locator("meta[name='robots']")).toHaveAttribute(
            "content",
            robotsAttendu(p.cle),
          );
        } else {
          expect(html).not.toContain('data-refonte="2027"');
          expect(html).not.toContain("/refonte/pages/glossaire-ressources.css");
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
        const erreurs: string[] = [];
        // L'adresse de la ressource est dans l'erreur : « Failed to load resource » seul ne dit pas laquelle.
        page.on(
          "console",
          (m) => m.type() === "error" && erreurs.push(`${m.text()} (${m.location().url})`),
        );
        await page.setViewportSize({ width: largeur, height: 900 });
        const r = await page.goto(p.chemin);
        expect(r?.ok()).toBe(true);
        await expect(page.locator("[data-refonte='2027']")).toHaveCount(1);
        await expect(page.locator("h1")).toHaveCount(1);
        await expect(page.locator("h1")).toHaveText(p.h1);
        await expect(page.locator("meta[name='robots']")).toHaveAttribute(
          "content",
          robotsAttendu(p.cle),
        );
        await pageStable(page, "glossaire-ressources.css");

        await exigerForme(page);

        // Cibles tactiles ≥ 44 px de haut au téléphone.
        if (largeur === 390) {
          const basses = await page.evaluate(() =>
            [...document.querySelectorAll(".p27 a, .p27 summary")]
              .filter((a) => {
                const b = a.getBoundingClientRect();
                return (
                  b.width > 0 &&
                  b.height > 0 &&
                  b.height < 43.5 &&
                  a.matches(".p27-btn, summary, .gr-t, .gr-lien, .gr-retour")
                );
              })
              .map((a) => (a.textContent ?? "").trim().slice(0, 30))
              .slice(0, 5),
          );
          expect(basses).toEqual([]);
        }

        await axeSansErreur(page);
        expect(erreurs).toEqual([]);
      });
    }

    test(`${p.chemin} : chaque lien de <main> répond (200 ou redirection)`, async ({
      page,
      request,
    }) => {
      // Le hub du glossaire porte plus de 100 liens : par lots de 10, avec une marge de temps.
      test.setTimeout(180_000);
      await page.goto(p.chemin);
      const hrefs = await liensDuMain(page);
      for (let i = 0; i < hrefs.length; i += 10) {
        const lot = hrefs.slice(i, i + 10);
        const reponses = await Promise.all(lot.map((h) => request.get(h, { maxRedirects: 5 })));
        reponses.forEach((r, k) => expect(r.ok(), lot[k]).toBe(true));
      }
    });
  }
});
