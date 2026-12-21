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
 * Presse v2027 (salle de presse et kit média) : aperçu admin (cookie d'aperçu, projet `chromium` seulement : cookie `Secure`).
 * Aperçu éteint : aucune trace de la nouvelle version. Aucune réservation, aucun formulaire envoyé.
 * Largeurs : 360 (Galaxy S), 375 (iPhone SE), 390, 768, 1440.
 */
const PAGES = [
  { cle: "presse", url: "/fr/presse", h1: "Salle de presse Axion-IA.com", feuille: "presse.css" },
  {
    cle: "presse",
    url: "/fr/presse/kit-media",
    h1: "Kit média et contact presse",
    feuille: "presse.css",
  },
] as const;

for (const p of PAGES) {
  test.describe(`${p.url} v2027, aperçu éteint`, () => {
    test(
      pageAllumee(p.cle)
        ? "le public reçoit la nouvelle page : marqueur, feuille, index,follow"
        : "le public reçoit l'ancienne page : aucun marqueur ni feuille de la refonte",
      async ({ page }) => {
        const r = await page.goto(p.url);
        if (pageAllumee(p.cle)) {
          // Le kit média est une route NOUVELLE : 404 tant que la clé est « ancienne », 200 une fois « nouvelle ».
          expect(r?.status()).toBe(200);
          const html = await page.content();
          expect(html).toContain(`data-page="${p.cle}"`);
          expect(html).toContain(`/refonte/pages/${p.feuille}`);
          await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
            "content",
            robotsAttendu(p.cle),
          );
          return;
        }
        // Le kit média est une route NOUVELLE : tant que la clé est « ancienne », 404 pour le public (comme avant).
        if (p.url.endsWith("/kit-media")) expect(r?.status()).toBe(404);
        else expect(r?.ok()).toBe(true);
        const html = await page.content();
        expect(html).not.toContain(`data-page="${p.cle}"`);
        expect(html).not.toContain(`/refonte/pages/${p.feuille}`);
        // Une balise `preload` peut apparaître après hydratation (préchargement des liens vers les pages allumées) : seule une feuille APPLIQUÉE compte.
        expect(html).not.toMatch(/<link[^>]*rel="stylesheet"[^>]*socle-2027\.css/);
        expect(html).not.toMatch(/<style[^>]*data-href="[^"]*socle-2027\.css/);
      },
    );
  });

  test.describe(`${p.url} v2027, aperçu allumé`, () => {
    test.skip(({ browserName }) => browserName !== "chromium", "cookie d'aperçu Secure : chromium");

    for (const [largeur, hauteur] of [
      [360, 800],
      [375, 667],
      [390, 844],
      [768, 1024],
      [1440, 900],
    ] as const) {
      test(`${largeur} px : H1, robots, 0 erreur console, axe, liens, rien ne déborde`, async ({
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
        const r = await page.goto(p.url);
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
          new RegExp(`${p.url}$`),
        );

        const deborde = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
        );
        expect(deborde).toBe(false);

        // Texte courant : jamais sous 16 px.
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

        // Images non déformées.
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

        // La feuille de la page est réellement chargée.
        const feuille = await feuilleAppliquee(page, p.feuille);
        expect(feuille).toBe(true);

        // Cibles tactiles : les liens et boutons visibles de <main> font 44 px de haut au moins au téléphone.
        if (largeur < 768) {
          const petitesCibles = await page.evaluate(() =>
            [...document.querySelectorAll<HTMLElement>("main .p27 :is(a.p27-btn, summary)")]
              .filter((el) => el.offsetParent)
              .filter((el) => el.getBoundingClientRect().height < 44)
              .map((el) => el.textContent?.trim().slice(0, 30)),
          );
          expect(petitesCibles).toEqual([]);
        }

        await axeSansErreur(page);

        // Les liens ne dépendent pas de la largeur : contrôle une seule fois, à la première.
        if (largeur === 360) await verifierLiensDuMain(page);
        expect(erreurs).toEqual([]);
      });
    }

    test("aucun montant autre que le prix de la Journée IA et son seuil de remboursement ; formulaire presse sur le kit", async ({
      page,
    }) => {
      await activerApercu(page);
      await page.goto(p.url);
      const texte = (await page.locator("main").innerText()).replace(/[\u00a0\u202f]/g, " ");
      const montants = [...texte.matchAll(/\d[\d ]*\s?€/g)].map((m) => m[0].trim());
      for (const m of montants) expect(["1 490 €", "10 000 €"], m).toContain(m);
      expect(texte).not.toMatch(/TTC|1 788|1 690/);
      if (p.url.endsWith("/kit-media")) await expect(page.locator("form")).toHaveCount(1);
      await eteindreApercu(page);
    });
  });
}

/**
 * Communiqués retirés (16/12, « aucun 404 ») : redirection permanente vers la salle de presse de la même langue,
 * sans cookie d'aperçu, que `presse-communique` soit sur ancienne ou sur nouvelle. Une adresse jamais existée : 404.
 */
test.describe("communiqués retirés : redirection permanente", () => {
  for (const slug of ["methode-axionia-quatre-etapes", "souverainete-ue-hebergement-axionia"]) {
    test(`/fr/presse/${slug} → 301 /fr/presse`, async ({ request }) => {
      const r = await request.get(`/fr/presse/${slug}`, { maxRedirects: 0 });
      expect([301, 308]).toContain(r.status());
      expect(new URL(r.headers()["location"]!, "http://x").pathname).toBe("/fr/presse");
    });
    test(`/en/press/${slug} → redirection permanente vers la salle de presse`, async ({
      request,
    }) => {
      const r = await request.get(`/en/press/${slug}`, { maxRedirects: 0 });
      expect([301, 308]).toContain(r.status());
      expect(new URL(r.headers()["location"]!, "http://x").pathname).toMatch(
        /^\/(fr\/presse|en\/press)$/,
      );
    });
  }
  test("une adresse qui n'a jamais existé reste en 404", async ({ request }) => {
    const r = await request.get("/fr/presse/jamais-existe-xyz", { maxRedirects: 0 });
    expect(r.status()).toBe(404);
  });
});
