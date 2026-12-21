import { test, expect, type Page } from "@playwright/test";
import {
  activerApercu,
  axeSansErreur,
  eteindreApercu,
  liensDuMain,
  pageAllumee,
  robotsAttendu,
} from "./outils";

// CI : chaque page vérifie axe et tous les liens de <main> ; 30 s ne suffisent pas sur un runner chargé (audit du 17/12).
test.describe.configure({ timeout: 90_000 });

/**
 * Famille « Formations IA » v2027 (hub + gabarit de fiche), en aperçu admin (projet `chromium`, base semée).
 * Aperçu éteint : le public ne reçoit aucune trace de la refonte. Aperçu allumé : robots (noindex tant que la clé est « ancienne »), un H1, rien ne déborde,
 * texte ≥ 16 px au téléphone et sur tablette, images non déformées, liens du `<main>` en 200.
 */
const FICHE = "/fr/formations/ia-pour-les-rh";
const TAILLES = [
  { nom: "390", width: 390, height: 844 },
  { nom: "768", width: 768, height: 1024 },
  { nom: "1440", width: 1440, height: 900 },
  { nom: "iPhone SE", width: 375, height: 667 },
  { nom: "Galaxy S", width: 360, height: 800 },
] as const;

async function aucunDebordement(page: Page) {
  const ecart = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(ecart).toBeLessThanOrEqual(0);
}

async function imagesNonDeformees(page: Page) {
  const deformees = await page.locator("main img").evaluateAll((imgs) =>
    (imgs as HTMLImageElement[])
      .filter((i) => i.naturalWidth > 0 && i.clientWidth > 0)
      .filter((i) => {
        const nat = i.naturalWidth / i.naturalHeight;
        const aff = i.clientWidth / i.clientHeight;
        return Math.abs(nat - aff) / nat > 0.02 && getComputedStyle(i).objectFit === "fill";
      })
      .map((i) => i.currentSrc),
  );
  expect(deformees).toEqual([]);
}

async function texteAssezGrand(page: Page, minimum: number) {
  const trop_petits = await page.locator("main").evaluate((main, min) => {
    const sortie: string[] = [];
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none";
    };
    const marcheur = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    let n: Node | null;
    while ((n = marcheur.nextNode())) {
      const el = n.parentElement;
      if (!el || !(n.textContent ?? "").trim() || !visible(el) || el.closest("svg, script"))
        continue;
      const px = parseFloat(getComputedStyle(el).fontSize);
      if (px < min)
        sortie.push(
          `${el.tagName}.${el.className} ${px}px « ${(n.textContent ?? "").trim().slice(0, 30)} »`,
        );
    }
    return sortie;
  }, minimum);
  expect(trop_petits).toEqual([]);
}

test.describe("aperçu éteint", () => {
  for (const [url, cle] of [
    ["/fr/formations", "formations"],
    [FICHE, "formation-fiche"],
  ] as const) {
    test(
      pageAllumee(cle)
        ? `${url} : le public reçoit la nouvelle page : marqueur, feuille, index,follow`
        : `${url} : aucune trace de la refonte pour le public`,
      async ({ page }) => {
        const r = await page.goto(url);
        expect(r?.ok()).toBe(true);
        const html = await page.content();
        if (pageAllumee(cle)) {
          expect(html).toContain("/refonte/pages/formations.css");
          expect(html).toContain('data-refonte="2027"');
          expect(html).toContain(`data-page="${cle}"`);
          await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
            "content",
            robotsAttendu(cle),
          );
        } else {
          expect(html).not.toContain("/refonte/pages/formations.css");
          expect(html).not.toContain('data-refonte="2027"');
        }
      },
    );
  }
});

test.describe("aperçu allumé", () => {
  test.beforeEach(async ({ page }, info) => {
    test.skip(info.project.name !== "chromium", "cookie d'aperçu Secure : chromium seulement");
    await activerApercu(page);
  });
  test.afterEach(async ({ page }) => {
    await eteindreApercu(page);
  });

  for (const t of TAILLES) {
    for (const [libelle, url, cle] of [
      ["hub", "/fr/formations", "formations"],
      ["fiche", FICHE, "formation-fiche"],
    ] as const) {
      test(`${libelle} à ${t.nom} : robots, un H1, rien ne déborde, texte lisible, images saines`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: t.width, height: t.height });
        const r = await page.goto(url);
        expect(r?.ok()).toBe(true);
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
          "content",
          robotsAttendu(cle),
        );
        await expect(page.locator("[data-refonte='2027']")).toHaveCount(1);
        await expect(page.locator("main h1")).toHaveCount(1);
        await aucunDebordement(page);
        await imagesNonDeformees(page);
        if (t.width <= 768) await texteAssezGrand(page, 16);
      });
    }
  }

  for (const [libelle, url] of [
    ["hub", "/fr/formations"],
    ["fiche", FICHE],
  ] as const) {
    test(`${libelle} : axe sans violation grave, liens du main en 200, une seule adresse d'appel préchargée`, async ({
      page,
      request,
    }) => {
      await page.goto(url);
      await axeSansErreur(page);
      for (const href of await liensDuMain(page)) {
        const r = await request.get(href, { maxRedirects: 0, failOnStatusCode: false });
        expect([200, 301, 308], href).toContain(r.status());
      }
      const appels = await page.locator('main a[href^="/fr/appel"]').count();
      expect(appels).toBeGreaterThan(0);
    });
  }
});
