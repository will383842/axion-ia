/**
 * La carte de France est LA MÊME sur toutes les pages (décision du dirigeant) : mesurée à l'écran sur les deux pages
 * qui ne suivaient pas, à 390 px (doigt) et à 1440 px (souris).
 *  1. la carte est visible : dessin d'au moins 280 px de large sur mobile, 480 px sur PC ;
 *  2. aucun texte de la carte sous 12 px à l'écran ;
 *  3. rien ne déborde en largeur, noms de régions les plus longs compris ;
 *  4. sur mobile, chaque cible de la carte fait au moins 44 px ;
 *  5. le zoom de la carte de référence arrive.
 *
 * `/fr/devenir-commercial-ia` ne porte la carte que si l'interrupteur `equipe.page_rejoindre` est allumé (page en
 * ISR : un test ne peut pas l'allumer, cf. `equipe-rejoindre.spec.ts`). Éteint, le MÊME composant (`CarteRegions`)
 * est mesuré sur la page de démonstration, avec des fiches fictives : la mesure a toujours lieu.
 */
import { expect, test, type Locator, type Page } from "@playwright/test";

const DEMO = "/fr/design/carte";
const REGIONS_METROPOLE = 13;

const ECRANS = [
  { largeur: 390, hauteur: 844, mobile: true, min: 280 },
  { largeur: 1440, hauteur: 900, mobile: false, min: 480 },
] as const;

async function aller(page: Page, url: string) {
  const reponse = await page.goto(url, { waitUntil: "domcontentloaded" });
  expect(reponse?.status()).toBe(200);
  await page
    .getByRole("button", { name: "Refuser" })
    .click({ timeout: 4000 })
    .catch(() => undefined);
}

async function mesurer(carte: Locator) {
  return carte.evaluate((figure) => {
    const visible = (e: Element) => {
      const s = getComputedStyle(e);
      return s.display !== "none" && s.visibility !== "hidden" && e.getClientRects().length > 0;
    };
    const horsCarte = "style, script, title, .sr-only";
    const petits: string[] = [];
    const textes = document.createTreeWalker(figure, NodeFilter.SHOW_TEXT);
    while (textes.nextNode()) {
      const texte = textes.currentNode.textContent?.trim() ?? "";
      const e = textes.currentNode.parentElement;
      if (!texte || !e || e.closest(horsCarte) || !visible(e)) continue;
      const px = parseFloat(getComputedStyle(e).fontSize);
      if (px < 12) petits.push(`${texte} (${px} px)`);
    }
    const cibles = [...figure.querySelectorAll("a, button, label")].filter(
      (e) => visible(e) && !e.closest(horsCarte),
    );
    return {
      dessin: figure.querySelector("[data-calque]")!.getBoundingClientRect().width,
      petits,
      cibles: cibles.length,
      ciblesTropPetites: cibles.flatMap((e) => {
        const r = e.getBoundingClientRect();
        return r.width < 44 || r.height < 44
          ? [
              `${e.getAttribute("aria-label") ?? e.textContent} (${r.width.toFixed(1)} × ${r.height.toFixed(1)})`,
            ]
          : [];
      }),
    };
  });
}

/** Contrôle commun aux deux pages. Rend la carte, îlot de zoom arrivé. */
async function controler(page: Page, carte: Locator, ecran: (typeof ECRANS)[number]) {
  await expect(carte).toBeVisible();
  await carte.evaluate((e) => window.scrollBy(0, e.getBoundingClientRect().top - 84));
  await expect(carte.locator('[data-action="plus"]')).toBeVisible({ timeout: 20_000 });
  const m = await mesurer(carte);
  expect(m.dessin).toBeGreaterThanOrEqual(ecran.min);
  expect(m.petits, "textes sous 12 px").toEqual([]);
  expect(m.cibles).toBeGreaterThan(5);
  if (ecran.mobile) expect(m.ciblesTropPetites, "cibles sous 44 px").toEqual([]);
  // Comparé à la largeur demandée, pas à `innerWidth` : un navigateur mobile élargit sa vue au contenu qui déborde.
  const largeur = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(largeur).toBeLessThanOrEqual(ecran.largeur);
}

for (const ecran of ECRANS) {
  test.describe(`la même carte de France à ${ecran.largeur} px`, () => {
    test.use({
      viewport: { width: ecran.largeur, height: ecran.hauteur },
      hasTouch: ecran.mobile,
    });

    test("/fr/un-a-un : carte de référence visible, lisible, sans débordement", async ({
      page,
    }) => {
      await aller(page, "/fr/un-a-un");
      await controler(page, page.locator("#partout [data-carte-france-unique]"), ecran);
    });

    test("/fr/devenir-commercial-ia : une cible par région, légende, outre-mer et zoom", async ({
      page,
    }) => {
      await aller(page, "/fr/devenir-commercial-ia");
      if ((await page.locator("[data-page-rejoindre]").count()) === 0) {
        test.info().annotations.push({
          type: "interrupteur",
          description: `equipe.page_rejoindre éteint : CarteRegions mesurée sur ${DEMO}`,
        });
        await aller(page, DEMO);
      }
      const carte = page.locator("[data-carte-presence]");
      await controler(page, carte, ecran);
      const legende = carte.getByRole("list", { name: "Légende de la carte" });
      await expect(legende.getByText("Déjà présent")).toBeVisible();
      await expect(legende.getByText("Place libre")).toBeVisible();
      await expect(carte.getByRole("list", { name: "Outre-mer" })).toBeVisible();
      await expect(carte.locator('.pt[data-role="region"]')).toHaveCount(REGIONS_METROPOLE);

      const region = carte.locator('.pt[data-point="auvergne-rhone-alpes"]');
      const fiche = region.locator(".fiche");
      await expect(fiche).toBeHidden();
      // Au clavier comme au doigt, chaque région ouvre sa petite fiche, entière dans l'écran.
      const doigt = await page.evaluate(() => matchMedia("(hover: none)").matches);
      if (doigt) await region.locator("label").tap();
      else await region.locator("a.souris").focus();
      await expect(fiche).toBeVisible();
      await expect(fiche.getByRole("link", { name: /Voir la page de la région/ })).toBeVisible();
      const boite = (await fiche.boundingBox())!;
      expect(boite.x).toBeGreaterThanOrEqual(0);
      expect(boite.x + boite.width).toBeLessThanOrEqual(ecran.largeur);
    });
  });
}
