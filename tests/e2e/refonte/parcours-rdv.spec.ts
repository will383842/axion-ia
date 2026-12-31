import { test, expect, type Page } from "@playwright/test";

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
 * Parcours de rendez-vous v2027 (écran 1 et porte 2) : aperçu admin (cookie d'aperçu, projet `chromium` seulement :
 * cookie `Secure`). Aperçu éteint : aucune trace de la nouvelle version, la porte 2 est un 404.
 *
 * ⛔ AUCUNE réservation, AUCUN formulaire envoyé : en CI le jeton Calendly est absent (module inerte, créneaux
 * indisponibles, `RESERVATION_DIRECTE_ACTIVE` éteint) ; le formulaire, le champ piège et la confirmation sont couverts
 * par les tests unitaires avec un FAUX Calendly (`l-action-accepte-les-deux-formes.spec.ts`, décision D7).
 */
const LARGEURS = [
  { l: 360, h: 740 }, // Galaxy S
  { l: 375, h: 667 }, // iPhone SE
  { l: 390, h: 844 },
  { l: 768, h: 1024 },
  { l: 1440, h: 900 },
] as const;

// Écran 1 : indexable une fois la clé « appel » allumée. Porte 2 : `noindex,follow` dans ses métadonnées v2027 elles-mêmes
// (`meta-2027.ts`), donc `noindex` aussi page allumée.
const PAGES = [
  { chemin: "/fr/appel", h1: "Réserver un appel", robots: robotsAttendu("appel") },
  {
    chemin: "/fr/appel/demande-diagnostic",
    h1: "Décrivez d’abord votre besoin",
    robots: /noindex/,
  },
] as const;

const APPEL_ALLUME = pageAllumee("appel");

async function controles(page: Page) {
  await exigerForme(page);

  // Cibles tactiles : chaque lien et bouton visible du corps fait au moins 44 px de haut.
  const basses = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(".p27 :is(.autres a,a.hre,a.bouton,button,summary)")]
      .filter((e) => e.offsetParent)
      .filter((e) => e.getBoundingClientRect().height < 44)
      .map((e) => `${e.tagName}.${e.className}`)
      .slice(0, 5),
  );
  expect(basses).toEqual([]);
}

test.describe("Parcours de rendez-vous v2027, aperçu éteint", () => {
  test(
    APPEL_ALLUME
      ? "/fr/appel : le public reçoit la nouvelle page : marqueur, feuille, index,follow"
      : "/fr/appel : le public reçoit l'ancienne page",
    async ({ page }) => {
      const r = await page.goto("/fr/appel");
      expect(r?.ok()).toBe(true);
      const html = await page.content();
      if (APPEL_ALLUME) {
        expect(html).toContain('data-refonte="2027"');
        expect(html).toContain('data-page="appel"');
        expect(html).toContain("/refonte/pages/appel.css");
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
          "content",
          robotsAttendu("appel"),
        );
      } else {
        expect(html).not.toContain('data-refonte="2027"');
        expect(html).not.toContain("/refonte/pages/appel.css");
        // Une balise `preload` peut apparaître après hydratation (préchargement des liens vers les pages allumées) : seule une feuille APPLIQUÉE compte.
        expect(html).not.toMatch(/<link[^>]*rel="stylesheet"[^>]*socle-2027\.css/);
        expect(html).not.toMatch(/<style[^>]*data-href="[^"]*socle-2027\.css/);
      }
    },
  );

  test(
    APPEL_ALLUME
      ? "/fr/appel/demande-diagnostic : le public reçoit la porte 2 (200, marqueur, feuille, noindex,follow)"
      : "/fr/appel/demande-diagnostic : 404 tant que la nouvelle version n'est pas rendue",
    async ({ page }) => {
      const r = await page.goto("/fr/appel/demande-diagnostic");
      if (APPEL_ALLUME) {
        expect(r?.status()).toBe(200);
        const html = await page.content();
        expect(html).toContain('data-refonte="2027"');
        expect(html).toContain('data-page="appel"');
        expect(html).toContain("/refonte/pages/appel.css");
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
      } else {
        expect(r?.status()).toBe(404);
      }
    },
  );

  test(
    APPEL_ALLUME
      ? "/fr/appel?rdv=demande-diagnostic : le public reçoit la porte 2 de la nouvelle page"
      : "/fr/appel?rdv=demande-diagnostic reste l'ancienne page",
    async ({ page }) => {
      const r = await page.goto("/fr/appel?rdv=demande-diagnostic");
      expect(r?.ok()).toBe(true);
      const html = await page.content();
      if (APPEL_ALLUME) {
        expect(html).toContain('data-refonte="2027"');
        expect(html).toContain('data-page="appel"');
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
      } else {
        expect(html).not.toContain('data-refonte="2027"');
      }
    },
  );
});

test.describe("Parcours de rendez-vous v2027, aperçu allumé", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "cookie d'aperçu Secure : chromium");

  for (const p of PAGES) {
    for (const { l, h } of LARGEURS) {
      test(`${p.chemin} à ${l} px : H1, robots, 0 erreur console, pas de débordement, texte ≥ 16 px, cibles ≥ 44 px`, async ({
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

        await expect(page.locator('[data-refonte="2027"][data-page="appel"]')).toHaveCount(1);
        await expect(page.locator("h1")).toHaveCount(1);
        await expect(page.locator("h1")).toContainText(p.h1);
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", p.robots);
        // Calendrier visible d'office ; quatre liens discrets pour les autres profils.
        await expect(page.locator(".autres a")).toHaveCount(4);
        for (const lien of await page.locator(".autres a").all()) await expect(lien).toBeVisible();
        await expect(page.locator("#creneaux")).toBeVisible();
        // Le calendrier commence dans le premier écran du plus petit téléphone.
        if (l === 360)
          expect(
            await page
              .locator("#creneaux h2")
              .evaluate((e) => e.getBoundingClientRect().bottom <= window.innerHeight),
          ).toBe(true);
        await controles(page);

        const feuille = await feuilleAppliquee(page, "/appel.css");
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

  test("sans jeton Calendly (CI) : « Écrivez-nous », aucun créneau, aucune iframe, rien ne part chez Calendly", async ({
    page,
  }) => {
    const appelsCalendly: string[] = [];
    page.on("request", (rq) => {
      if (/calendly\.com/.test(rq.url())) appelsCalendly.push(rq.url());
    });
    await activerApercu(page);
    await page.goto("/fr/appel");
    await expect(page.locator("#creneaux")).toBeVisible();
    if ((await page.locator("a.hre").count()) === 0) {
      await expect(page.getByText("Les créneaux ne s’affichent pas pour le moment.")).toBeVisible();
      await expect(
        page.locator("main").getByRole("link", { name: "Nous écrire" }).first(),
      ).toHaveAttribute("href", "/fr/contact");
    }
    await expect(page.locator("iframe")).toHaveCount(0);
    expect(appelsCalendly).toEqual([]);
  });

  for (const l of [320, 375]) {
    test(`/fr/appel à ${l} px, calendrier : liens de créneau ≥ 44 px`, async ({ page }) => {
      await activerApercu(page);
      await page.setViewportSize({ width: l, height: 700 });
      await page.goto("/fr/appel");
      await expect(page.locator("#creneaux")).toBeVisible();
      await controles(page);
      await eteindreApercu(page);
    });
  }

  test("un choix qui n'est pas client ouvre son panneau, sans calendrier, et permet de revenir", async ({
    page,
  }) => {
    await activerApercu(page);
    await page.goto("/fr/appel");
    await page.locator('.autres a[href="#candidat"]').click();
    await expect(page.locator("#candidat")).toBeVisible();
    await expect(page.locator("#creneaux")).toBeHidden();
    await page.locator("#candidat").getByRole("link", { name: "Revenir au calendrier" }).click();
    await expect(page.locator("#candidat")).toBeHidden();
    await expect(page.locator("#creneaux")).toBeVisible();
  });

  test("« Journaliste » mène droit au formulaire presse, sans panneau", async ({ page }) => {
    await activerApercu(page);
    await page.goto("/fr/appel");
    await expect(page.locator("#presse")).toHaveCount(0);
    const lien = page.locator(".autres").getByRole("link", { name: "Journaliste" });
    await expect(lien).toHaveAttribute("href", "/fr/presse#presse-form");
    await lien.click();
    await expect(page).toHaveURL(/\/fr\/presse#presse-form$/);
    await expect(page.locator("#presse-form")).toBeInViewport();
    await eteindreApercu(page);
  });

  test("écran 2 sans réservation directe : retour au calendrier, jamais un formulaire vide", async ({
    page,
  }) => {
    await activerApercu(page);
    const futur = new Date(Date.now() + 3 * 86_400_000).toISOString();
    await page.goto(`/fr/appel/reserver?debut=${encodeURIComponent(futur)}&rdv=diagnostic`);
    // `RESERVATION_DIRECTE_ACTIVE` est éteint en CI : l'écran 2 renvoie au calendrier.
    if (await page.locator("form.form").count()) {
      await expect(page.locator("h1")).toContainText("Vos coordonnées");
      await expect(page.locator('input[name="entreprise"]')).toHaveAttribute("required", "");
      await expect(page.locator('input[name="telephone"]')).toHaveAttribute("required", "");
      await expect(page.locator('textarea[name="un_mot"]')).toHaveAttribute("maxlength", "500");
      // Formulaire court : blocs à petit titre, « un mot » replié, listes déroulantes (jamais de radios) hors taille,
      // bouton de 56 px.
      await expect(page.locator("form.form-blocs h2.bloc-t").first()).toHaveText("Vos coordonnées");
      await expect(page.locator("details.mot")).not.toHaveAttribute("open", "");
      await expect(page.locator("form.form-blocs .choix.q4")).toHaveCount(0);
      expect(
        await page
          .locator('button[type="submit"]')
          .evaluate((b) => b.getBoundingClientRect().height),
      ).toBe(56);
    } else {
      expect(page.url()).toMatch(/\/fr\/appel/);
    }
    await eteindreApercu(page);
  });

  test("confirmation « en cours de vérification » au dessin 2027 (aucun appel extérieur)", async ({
    page,
  }) => {
    await activerApercu(page);
    await page.goto("/fr/appel/confirme?incertain=1");
    await expect(page.locator('[data-refonte="2027"]')).toHaveCount(1);
    await expect(page.locator("h1")).toHaveText("Nous vérifions votre réservation.");
    await expect(page.getByRole("link", { name: "Écrire depuis la page Contact" })).toBeVisible();
    await eteindreApercu(page);
  });
});
