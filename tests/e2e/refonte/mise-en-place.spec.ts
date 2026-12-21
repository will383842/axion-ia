import { test, expect, type Page } from "@playwright/test";
import {
  activerApercu,
  axeSansErreur,
  eteindreApercu,
  pageAllumee,
  robotsAttendu,
  verifierLiensDuMain,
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

async function sansDebordement(page: Page) {
  const ecart = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(ecart).toBeLessThanOrEqual(0);
}

/** Aucun texte visible sous 16 px au téléphone (hors SVG décoratifs). */
async function texteAuMoins16px(page: Page) {
  const trop = await page.evaluate(() => {
    const out: string[] = [];
    const racine = document.querySelector(".p27");
    if (!racine) return ["racine .p27 absente"];
    const walker = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n.textContent?.trim();
      const el = n.parentElement;
      if (!t || !el || el.closest("svg,script,style,[aria-hidden='true']")) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const px = parseFloat(getComputedStyle(el).fontSize);
      if (px < 16) out.push(`${Math.round(px)} px : ${t.slice(0, 40)}`);
    }
    return out;
  });
  expect(trop).toEqual([]);
}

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
        await sansDebordement(page);
        if (l.width <= 768) await texteAuMoins16px(page);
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
    const questions = page.locator(".mp-faq details[name]");
    await questions.nth(0).locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(questions.nth(0)).toHaveAttribute("open", "");
    await questions.nth(1).locator("summary").focus();
    await page.keyboard.press("Enter");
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
        expect(html).toContain("/refonte/pages/mise-en-place.css");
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
