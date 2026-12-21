/**
 * CLS des boutons de hero : positions relatives avec et sans la police web, à 360 et 412 px.
 *
 * Principe : on charge la page une fois police web bloquée (repli système), une fois chargée,
 * et on compare la HAUTEUR de chaque bouton et l'ÉCART entre les deux boutons. On compare des
 * positions relatives (pas `top`) : le titre au-dessus peut, lui, changer de nombre de lignes,
 * ce qui relève d'un autre correctif. Les boutons, eux, ne doivent pas bouger l'un par rapport
 * à l'autre. Sur les pages ServiceHero, ils sont empilés et pleine largeur sous 640 px.
 */
import { test, expect, type Page } from "@playwright/test";

const LARGEURS = [360, 412] as const;
// Largeurs du correctif des métriques de repli (2026-12-16) : 340 à 412 px.
const LARGEURS_REPLI = [340, 360, 390, 412] as const;
const TOLERANCE = 1;

async function mesurer(page: Page, selecteurs: string[], racine = "body") {
  return page.evaluate(
    ([sels, rac]) => {
      const decalage = window.scrollY;
      const boites = sels.map((s) => {
        const el = [...document.querySelectorAll(`${rac} a`)].find((a) =>
          new RegExp(s).test(a.textContent ?? ""),
        );
        if (!el) throw new Error(`bouton introuvable : ${s}`);
        const r = el.getBoundingClientRect();
        return {
          top: r.top + decalage,
          bottom: r.bottom + decalage,
          height: r.height,
          width: r.width,
        };
      });
      return { boites, ecart: boites[1]!.top - boites[0]!.bottom };
    },
    [selecteurs, racine] as const,
  );
}

async function charger(page: Page, url: string, policeBloquee: boolean) {
  if (policeBloquee) await page.route(/\.(woff2?|ttf|otf)(\?|$)/, (r) => r.abort());
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
}

const CAS = [
  {
    // Accueil v2027 (groupe 1 allumé) : le lien « Pour commencer : la Journée IA » puis « Réserver un appel » (dans <main>, pas l'en-tête).
    nom: "accueil",
    url: "/fr",
    boutons: ["Pour commencer.{1,4}la.Jou", "Réserver un appel"],
    racine: "main",
    pleineLargeur: false,
  },
  {
    nom: "/appel",
    url: "/fr/appel",
    // Page v2027 (clé `appel` à « nouvelle ») : les deux boutons du haut sont les deux portes du parcours.
    boutons: ["Réserver un appel", "Décrire d.abord mon besoin"],
    racine: ".rd-portes",
    pleineLargeur: false,
  },
] as const;

for (const largeur of LARGEURS_REPLI) {
  for (const cas of CAS) {
    test(`${cas.nom} @${largeur} px : hauteurs et écart des boutons stables sans la police`, async ({
      browser,
    }) => {
      const resultats = [];
      for (const bloquee of [true, false]) {
        const ctx = await browser.newContext({ viewport: { width: largeur, height: 800 } });
        const page = await ctx.newPage();
        await charger(page, cas.url, bloquee);
        resultats.push(await mesurer(page, [...cas.boutons], cas.racine));
        await ctx.close();
      }
      const [sans, avec] = resultats as [
        Awaited<ReturnType<typeof mesurer>>,
        Awaited<ReturnType<typeof mesurer>>,
      ];
      for (const i of [0, 1]) {
        expect(Math.abs(sans.boites[i]!.height - avec.boites[i]!.height)).toBeLessThanOrEqual(
          TOLERANCE,
        );
      }
      expect(Math.abs(sans.ecart - avec.ecart)).toBeLessThanOrEqual(TOLERANCE);
      // Position absolue : c'est elle que le CLS mesure. Elle tient si le texte au-dessus garde
      // le même nombre de lignes au swap (métriques de la police de repli, globals.css).
      for (const i of [0, 1]) {
        expect(Math.abs(sans.boites[i]!.top - avec.boites[i]!.top)).toBeLessThanOrEqual(TOLERANCE);
      }
    });
  }
}

test.describe("pages ServiceHero : boutons empilés pleine largeur sous 640 px", () => {
  for (const largeur of LARGEURS) {
    test(`/fr/audit @${largeur} px`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: largeur, height: 800 } });
      const page = await ctx.newPage();
      await charger(page, "/fr/audit", false);
      const liens = page.locator("section").first().locator("h1 ~ div a");
      const n = await liens.count();
      expect(n).toBeGreaterThanOrEqual(2);
      const b0 = (await liens.nth(0).boundingBox())!;
      const b1 = (await liens.nth(1).boundingBox())!;
      expect(Math.abs(b0.width - b1.width)).toBeLessThanOrEqual(TOLERANCE);
      expect(b1.y).toBeGreaterThan(b0.y + b0.height - 1);
      expect(b0.width).toBeGreaterThan(largeur * 0.8);
      await ctx.close();
    });
  }
});
