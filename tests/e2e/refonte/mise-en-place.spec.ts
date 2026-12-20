import { test, expect, type Page } from "@playwright/test";
import { activerApercu, axeSansErreur, eteindreApercu, verifierLiensDuMain } from "./outils";

// CI : chaque page vérifie axe et tous les liens de <main> ; 30 s ne suffisent pas sur un runner chargé (audit du 17/12).
test.describe.configure({ timeout: 90_000 });

/**
 * « Mise en place de l'IA » v2027 : hub et gabarit par fonction, en APERÇU ADMIN (hub : clé « mise-en-place » à « nouvelle », en ligne ; gabarit par fonction : clé encore à « ancienne »).
 * Projet `chromium` seulement (cookie d'aperçu `Secure`). Aucun formulaire dans ces pages : aucun envoi.
 */
const PAGES = [
  { allumee: true, chemin: "/fr/implementation", h1: /Mise en place de l’IA/ },
  {
    allumee: false,
    chemin: "/fr/implementation/par-fonction/service-client",
    h1: /Automatiser votre service client/,
  },
  {
    allumee: false,
    chemin: "/fr/implementation/par-fonction/ventes-prospection",
    h1: /Automatiser vos ventes/,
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
    test(`${p.chemin} : H1, noindex, marqueur, axe, liens`, async ({ page }) => {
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
      if (p.allumee)
        await expect(page.locator('meta[name="robots"]').first()).not.toHaveAttribute(
          "content",
          /noindex/,
        );
      else
        await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
          "content",
          /noindex/,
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

  test("une tuile s'ouvre au clavier et l'accordéon est exclusif", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/fr/implementation/par-fonction/service-client");
    const tuiles = page.locator("details.mp-tile");
    await tuiles.nth(0).locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(tuiles.nth(0)).toHaveAttribute("open", "");
    await tuiles.nth(1).locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(tuiles.nth(0)).not.toHaveAttribute("open", "");
  });
});

test("public : le hub est en ligne (v2027, indexable), le gabarit par fonction reste l'ancienne page", async ({
  page,
}) => {
  await eteindreApercu(page);
  const hub = await page.goto("/fr/implementation");
  expect(hub?.ok()).toBe(true);
  const htmlHub = await page.content();
  expect(htmlHub).toContain('data-refonte="2027"');
  expect(htmlHub).toContain("/refonte/pages/mise-en-place.css");
  await expect(page.locator('meta[name="robots"]').first()).not.toHaveAttribute(
    "content",
    /noindex/,
  );
  for (const chemin of ["/fr/implementation/par-fonction/service-client"]) {
    const r = await page.goto(chemin);
    expect(r?.ok()).toBe(true);
    const html = await page.content();
    expect(html).not.toContain('data-refonte="2027"');
    expect(html).not.toContain("/refonte/pages/mise-en-place.css");
    // Une balise `preload` peut apparaître après hydratation (préchargement des liens vers les pages allumées) : seule une feuille APPLIQUÉE compte.
    expect(html).not.toMatch(/<link[^>]*rel="stylesheet"[^>]*socle-2027\.css/);
  }
});
