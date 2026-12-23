import { test, expect } from "@playwright/test";

import {
  activerApercu,
  axeSansErreur,
  eteindreApercu,
  verifierLiensDuMain,
  feuilleAppliquee,
  pageStable,
  pageAllumee,
  robotsAttendu,
  exigerForme,
} from "./outils";

/**
 * FAQ et AI Act v2027 : aperçu admin (cookie d'aperçu, projet `chromium` seulement : cookie `Secure`).
 * Aperçu éteint : aucune trace de la nouvelle version. Quatre routes : hub, thématique, fiche, AI Act.
 * Largeurs : 390, 768, 1440 + petits écrans (iPhone SE 375, Galaxy S 360).
 */
const ROUTES = [
  { cle: "faq", chemin: "/fr/faq", h1: "Questions fréquentes sur l’IA en entreprise" },
  {
    cle: "faq-thematique",
    chemin: "/fr/faq/par-thematique/process",
    h1: "Questions sur le déroulé d’une mission et vos données",
  },
  {
    cle: "faq-fiche",
    chemin: "/fr/faq/securite-donnees-ia",
    h1: "Mes données sont-elles partagées ?",
  },
  {
    cle: "ai-act",
    chemin: "/fr/faq/ai-act-2026",
    // Titre de la page livrée (contenu-2027.ts, AI_ACT.h1 ; verrouillé par faq-2027.spec.tsx). L'adresse ne
    // change pas ; la page ne cite plus le règlement.
    h1: "Former vos équipes à bien utiliser l’IA",
  },
] as const;

test.describe("FAQ et AI Act v2027, aperçu éteint", () => {
  for (const r of ROUTES) {
    test(
      pageAllumee(r.cle)
        ? `${r.chemin} : le public reçoit la nouvelle page : marqueur, feuille, index,follow`
        : `${r.chemin} : le public reçoit l'ancienne page, aucun marqueur ni feuille de la refonte`,
      async ({ page }) => {
        const rep = await page.goto(r.chemin);
        expect(rep?.ok()).toBe(true);
        const html = await page.content();
        if (pageAllumee(r.cle)) {
          expect(html).toContain(`data-page="${r.cle}"`);
          expect(html).toContain("/refonte/pages/faq.css");
          await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
            "content",
            robotsAttendu(r.cle),
          );
        } else {
          expect(html).not.toContain('data-refonte="2027"');
          expect(html).not.toContain("/refonte/pages/faq.css");
          // Une balise `preload` peut apparaître après hydratation (préchargement des liens vers les pages allumées) : seule une feuille APPLIQUÉE compte.
          expect(html).not.toMatch(/<link[^>]*rel="stylesheet"[^>]*socle-2027\.css/);
          expect(html).not.toMatch(/<style[^>]*data-href="[^"]*socle-2027\.css/);
        }
      },
    );
  }
});

const LARGEURS = [
  { nom: "Galaxy S", largeur: 360, hauteur: 780 },
  { nom: "iPhone SE", largeur: 375, hauteur: 667 },
  { nom: "390", largeur: 390, hauteur: 844 },
  { nom: "768", largeur: 768, hauteur: 1024 },
  { nom: "1440", largeur: 1440, hauteur: 900 },
] as const;

test.describe("FAQ et AI Act v2027, aperçu allumé", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "cookie d'aperçu Secure : chromium");

  for (const route of ROUTES)
    for (const { nom, largeur, hauteur } of LARGEURS) {
      test(`${route.chemin} · ${nom} (${largeur} px) : H1, robots, 0 erreur console, axe, liens, rien ne déborde, images non déformées`, async ({
        page,
      }) => {
        // La première largeur vérifie en plus chaque lien de <main> (105 adresses distinctes sur /fr/faq, 5 à 6 s
        // serveur au repos, plus sous quatre workers) : délai adapté à ce travail, les autres largeurs gardent 30 s.
        if (largeur === LARGEURS[0].largeur) test.setTimeout(90_000);
        const erreurs: string[] = [];
        page.on("pageerror", (e) => erreurs.push(e.message));
        page.on("console", (m) => {
          if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text()))
            erreurs.push(m.text());
        });

        await activerApercu(page);
        await page.setViewportSize({ width: largeur, height: hauteur });
        const r = await page.goto(route.chemin);
        expect(r?.ok()).toBe(true);

        await expect(page.locator(`[data-refonte="2027"][data-page="${route.cle}"]`)).toHaveCount(
          1,
        );
        await expect(page.locator("h1")).toHaveCount(1);
        await expect(page.locator("h1")).toContainText(route.h1);
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
          "content",
          robotsAttendu(route.cle),
        );
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
          "href",
          new RegExp(`${route.chemin}$`),
        );

        await pageStable(page, "faq.css");

        await exigerForme(page, {
          exclureDebord: ".fq-frise, .fq-art, .fq-ge, .fq-dep, .fq-autres, .fq-mcar, .fq-offres",
        });

        // La feuille de la page est réellement chargée.
        const feuille = await feuilleAppliquee(page, "faq.css");
        expect(feuille).toBe(true);

        // Cibles tactiles ≥ 44 px au téléphone.
        if (largeur < 600) {
          const minces = await page.evaluate(() =>
            [...document.querySelectorAll<HTMLElement>(".p27 a, .p27 summary")]
              .filter((e) => e.offsetParent)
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

        // Les liens ne dépendent pas de la largeur : contrôle une seule fois, à la première. `verifierLiensDuMain`
        // allonge lui-même le délai de ce test selon le nombre de liens (/fr/faq en porte environ 90) et exige un
        // statut < 400 pour CHAQUE lien : le nombre vérifié doit rester celui de la page.
        if (largeur === LARGEURS[0].largeur) {
          const verifies = await verifierLiensDuMain(page);
          expect(verifies).toBeGreaterThan(0);
        }
        expect(erreurs).toEqual([]);
      });
    }

  test("hub : « Réserver un appel » mène à /fr/appel (lien nu, origine dans l'événement), sans rien réserver", async ({
    page,
  }) => {
    await activerApercu(page);
    await page.goto("/fr/faq");
    // Le bouton du bloc final de la FAQ porte la classe `fq-btn` (BoutonAppel classe="fq-btn"), plus `p27-btn`.
    // H10 : lien nu ; l'emplacement part dans l'événement Plausible « Appel clic » (classe du lien).
    const bouton = page.locator("#appel-final a.fq-btn").first();
    await expect(bouton).toHaveAttribute("href", "/fr/appel");
    await expect(bouton).toHaveClass(new RegExp(`plausible-event-depuis=faq-fin(\\s|$)`));
    await eteindreApercu(page);
  });
});
