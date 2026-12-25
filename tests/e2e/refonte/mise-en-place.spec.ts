import { test, expect } from "@playwright/test";
import {
  activerApercu,
  axeSansErreur,
  eteindreApercu,
  pageAllumee,
  robotsAttendu,
  verifierLiensDuMain,
  exigerForme,
} from "./outils";

// CI : chaque page vérifie axe et tous les liens de <main> ; 30 s ne suffisent pas sur un runner chargé (audit du 17/12).
test.describe.configure({ timeout: 90_000 });

/**
 * « Mise en place de l'IA » v2027 : hub et gabarit par fonction, en APERÇU ADMIN (la clé reste à « ancienne »).
 * Projet `chromium` seulement (cookie d'aperçu `Secure`). Aucun formulaire dans ces pages : aucun envoi.
 */
const PAGES = [
  {
    chemin: "/fr/implementation",
    cle: "mise-en-place",
    h1: /Mise en place de l’IA[\s\u00a0\u202f]: la même équipe produit plus/,
  },
  {
    chemin: "/fr/implementation/par-fonction/service-client",
    cle: "mise-en-place-fonction",
    h1: /Service client et IA[\s\u00a0\u202f]: la même équipe répond plus vite/,
  },
  {
    chemin: "/fr/implementation/par-fonction/ventes-prospection",
    cle: "mise-en-place-fonction",
    h1: /Ventes et IA[\s\u00a0\u202f]: la même équipe relance plus tôt/,
  },
] as const;

/** Largeurs de la consigne : 390, 768, 1440 + iPhone SE (375) et Galaxy S (360). */
const LARGEURS = [
  { nom: "390", width: 390, height: 844 },
  { nom: "768", width: 768, height: 1024 },
  { nom: "1440", width: 1440, height: 900 },
  { nom: "iPhone SE", width: 375, height: 667 },
  { nom: "Galaxy S", width: 360, height: 740 },
] as const;

test.describe("aperçu allumé", () => {
  test.beforeEach(async ({ page }) => {
    await activerApercu(page);
  });

  for (const p of PAGES) {
    test(`${p.chemin} : H1, robots, marqueur, axe, liens`, async ({ page }) => {
      const erreurs: string[] = [];
      page.on("console", (m) => {
        if (m.type() === "error") erreurs.push(m.text());
      });
      await page.setViewportSize({ width: 1440, height: 900 });
      const r = await page.goto(p.chemin);
      expect(r?.ok()).toBe(true);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1")).toContainText(p.h1);
      await expect(page.locator('.p27[data-refonte="2027"]')).toHaveCount(1);
      await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
        "content",
        robotsAttendu(p.cle),
      );
      await axeSansErreur(page);
      await verifierLiensDuMain(page);
      expect(erreurs).toEqual([]);
    });

    for (const l of LARGEURS) {
      test(`${p.chemin} à ${l.nom} px : rien ne déborde${l.width <= 768 ? ", texte ≥ 16 px" : ""}`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: l.width, height: l.height });
        await page.goto(p.chemin);
        await exigerForme(page);
        // aucune image déformée : les images rendues gardent leur rapport naturel
        const deformees = await page.evaluate(() =>
          [...document.querySelectorAll(".p27 img")]
            .filter((i) => (i as HTMLImageElement).naturalWidth > 0)
            .filter((i) => {
              const im = i as HTMLImageElement;
              const a = im.naturalWidth / im.naturalHeight;
              const b = im.clientWidth / im.clientHeight;
              return Math.abs(a - b) / a > 0.02;
            })
            .map((i) => (i as HTMLImageElement).src),
        );
        expect(deformees).toEqual([]);
      });
    }
  }

  test("une question de la FAQ s'ouvre au clavier et l'accordéon est exclusif", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/fr/implementation/par-fonction/service-client");
    const questions = page.locator(".p27-faq details[name]");
    // La première réponse est ouverte dès le chargement (réponse directe visible) : on ouvre la deuxième au clavier.
    await expect(questions.nth(0)).toHaveAttribute("open", "");
    await questions.nth(1).locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(questions.nth(1)).toHaveAttribute("open", "");
    await expect(questions.nth(0)).not.toHaveAttribute("open", "");
  });
});

test(
  pageAllumee("mise-en-place") || pageAllumee("mise-en-place-fonction")
    ? "aperçu éteint : le public reçoit la nouvelle page là où l'interrupteur est allumé (marqueur, feuille, index,follow), l'ancienne ailleurs"
    : "aperçu éteint : aucune trace de la v2027 sur les pages publiques",
  async ({ page }) => {
    await eteindreApercu(page);
    for (const [chemin, cle] of [
      ["/fr/implementation", "mise-en-place"],
      ["/fr/implementation/par-fonction/service-client", "mise-en-place-fonction"],
    ] as const) {
      const r = await page.goto(chemin);
      expect(r?.ok()).toBe(true);
      const html = await page.content();
      if (pageAllumee(cle)) {
        expect(html).toContain('data-refonte="2027"');
        expect(html).toContain(`data-page="${cle}"`);
        // Les fonctions ont leur feuille (famille « Implémentation, sous-pages ») ; le hub garde la sienne.
        expect(html).toContain(
          cle === "mise-en-place"
            ? "/refonte/pages/mise-en-place.css"
            : "/refonte/pages/implementation-fonction.css",
        );
        await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
          "content",
          robotsAttendu(cle),
        );
      } else {
        expect(html).not.toContain('data-refonte="2027"');
        expect(html).not.toContain("/refonte/pages/mise-en-place.css");
        // Une balise `preload` peut apparaître après hydratation (préchargement des liens vers les pages allumées) : seule une feuille APPLIQUÉE compte.
        expect(html).not.toMatch(/<link[^>]*rel="stylesheet"[^>]*socle-2027\.css/);
        expect(html).not.toMatch(/<style[^>]*data-href="[^"]*socle-2027\.css/);
      }
    }
  },
);
