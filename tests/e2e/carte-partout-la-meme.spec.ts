/**
 * La carte de France est LA MÊME sur toutes les pages (décision du dirigeant) : mesurée à l'écran sur les deux pages
 * qui ne suivaient pas et sur la page de démonstration, à 320 et 390 px (doigt) et à 1440 px (souris).
 *  1. la carte est visible : dessin d'au moins 240 px de large à 320 px, 280 px à 390 px, 480 px sur PC ;
 *  2. aucun texte de la carte sous 12 px à l'écran ;
 *  3. rien ne déborde en largeur, noms de régions les plus longs compris ;
 *  4. sur mobile, chaque cible de la carte fait au moins 44 px ;
 *  5. le zoom de la carte de référence arrive ;
 *  6. les noms affichés ne se recouvrent pas, deux à deux, avant comme après l'arrivée du zoom.
 *  7. aucun nom d'outre-mer n'est coupé au milieu d'un mot, de 320 à 1920 px, sur les pages qui montrent la carte.
 *
 * `/fr/devenir-commercial-ia` ne porte la carte que si l'interrupteur `equipe.page_rejoindre` est allumé (page en
 * ISR : un test ne peut pas l'allumer, cf. `equipe-rejoindre.spec.ts`). Éteint, ce test est SAUTÉ, raison affichée.
 * La carte par région et celle des personnes ont leurs propres tests sur la page de démonstration (fiches fictives),
 * qui ne se présentent jamais comme une mesure de la vraie page.
 */
import { expect, test, type Locator, type Page } from "@playwright/test";

const DEMO = "/fr/design/carte";
const REGIONS_METROPOLE = 13;

const ECRANS = [
  { largeur: 320, hauteur: 640, mobile: true, min: 240 },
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
        // 0,05 px : le reste de calcul du moteur sous une transformation (43,99997), pas une cible plus petite.
        return r.width < 43.95 || r.height < 43.95
          ? [
              `${e.getAttribute("aria-label") ?? e.textContent} (${r.width.toFixed(1)} × ${r.height.toFixed(1)})`,
            ]
          : [];
      }),
    };
  });
}

/** Contrôle commun à toutes les cartes. Rend la main une fois l'îlot de zoom arrivé. */
async function controler(
  page: Page,
  carte: Locator,
  ecran: (typeof ECRANS)[number],
  ciblesMin = 6,
) {
  await expect(carte).toBeVisible();
  await carte.evaluate((e) => window.scrollBy(0, e.getBoundingClientRect().top - 84));
  await expect(carte.locator('[data-action="plus"]')).toBeVisible({ timeout: 20_000 });
  const m = await mesurer(carte);
  expect(m.dessin).toBeGreaterThanOrEqual(ecran.min);
  expect(m.petits, "textes sous 12 px").toEqual([]);
  expect(m.cibles).toBeGreaterThanOrEqual(ciblesMin);
  if (ecran.mobile) expect(m.ciblesTropPetites, "cibles sous 44 px").toEqual([]);
  // Comparé à la largeur demandée, pas à `innerWidth` : un navigateur mobile élargit sa vue au contenu qui déborde.
  const largeur = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(largeur).toBeLessThanOrEqual(ecran.largeur);
}

/** Noms affichés sur le dessin (points `.vl`, repères `[data-nom]`) et paires de boîtes qui se recouvrent. */
async function mesurerNoms(carte: Locator) {
  return carte.evaluate((figure) => {
    const noms = [...figure.querySelectorAll("[data-calque] :is(.vl, [data-nom])")].flatMap((e) => {
      const affiche = e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      const r = e.getBoundingClientRect();
      return affiche && r.width > 0 ? [{ nom: e.textContent ?? "", r }] : [];
    });
    const recouvrements = noms.flatMap((a, i) =>
      noms.slice(i + 1).flatMap((b) => {
        const l = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        // Un demi-pixel : l'arrondi du moteur, jamais un recouvrement visible.
        return l > 0.5 && h > 0.5
          ? [`${a.nom} / ${b.nom} (${l.toFixed(1)} × ${h.toFixed(1)})`]
          : [];
      }),
    );
    return { nombre: noms.length, recouvrements };
  });
}

/** Zoom arrivé : au moins `min` noms affichés, aucun n'en recouvre un autre (attente : fondus de 0,2 s terminés). */
async function nomsSansRecouvrement(carte: Locator, min = 1) {
  await expect(carte.locator("[data-zoom-pret]")).toHaveCount(1);
  await expect(async () => {
    const { nombre, recouvrements } = await mesurerNoms(carte);
    expect(nombre, "noms affichés").toBeGreaterThanOrEqual(min);
    expect(recouvrements, "noms qui se recouvrent").toEqual([]);
  }).toPass({ timeout: 5_000 });
}

/** Carte par région : une cible par région, légende, outre-mer, petite fiche entière dans l'écran. */
async function controlerRegions(page: Page, carte: Locator, ecran: (typeof ECRANS)[number]) {
  await controler(page, carte, ecran);
  // Sur mobile, la vue d'ensemble ne nomme pas les régions (carte trop étroite) : elles le sont dès le zoom ×2. Chaque
  // palier est mesuré, puis la vue d'ensemble revient.
  await nomsSansRecouvrement(carte, ecran.mobile ? 0 : 5);
  for (const niveau of [2, 4]) {
    await carte.locator('[data-action="plus"]').click();
    await expect(carte.locator(`.cfu-scene[data-niveau="${niveau}"]`)).toHaveCount(1);
    await nomsSansRecouvrement(carte, 2);
  }
  await carte.locator('[data-action="recentrer"]').click();
  await expect(carte.locator('.cfu-scene[data-niveau="1"]')).toHaveCount(1);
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
}

for (const ecran of ECRANS) {
  test.describe(`la même carte de France à ${ecran.largeur} px`, () => {
    test.use({
      viewport: { width: ecran.largeur, height: ecran.hauteur },
      hasTouch: ecran.mobile,
    });

    test("/fr/un-a-un : carte de référence visible, lisible, sans débordement ni outre-mer", async ({
      page,
    }) => {
      await aller(page, "/fr/un-a-un");
      const carte = page.locator("#partout [data-carte-france-unique]");
      // Sans fiche publiée ni outre-mer, il ne reste à toucher que les trois commandes du zoom.
      await controler(page, carte, ecran, 3);
      await nomsSansRecouvrement(carte);
      await expect(carte.getByRole("list", { name: "Outre-mer" })).toHaveCount(0);
    });

    test("/fr/devenir-commercial-ia : une cible par région, légende, outre-mer et zoom", async ({
      page,
    }) => {
      await aller(page, "/fr/devenir-commercial-ia");
      test.skip(
        (await page.locator("[data-page-rejoindre]").count()) === 0,
        "equipe.page_rejoindre éteint : la vraie page n'est pas servie, rien n'est mesuré ici",
      );
      await controlerRegions(page, page.locator("[data-carte-presence]"), ecran);
    });

    test("démonstration, carte par région : cibles, noms, légende et zoom", async ({ page }) => {
      await aller(page, DEMO);
      await controlerRegions(page, page.locator('[data-demo="apporteurs"] figure'), ecran);
    });

    // Le composant et l'usage de la section d'accueil `EquipePartoutEnFrance`, avec un profil dense.
    test("démonstration, carte des personnes : cibles de 44 px, noms sans recouvrement", async ({
      page,
    }) => {
      await aller(page, DEMO);
      const carte = page.locator('[data-demo="personnes"] figure');
      await controler(page, carte, ecran);
      await nomsSansRecouvrement(carte);
      const points = await carte.locator(".pt[data-point] .dot").evaluateAll((els) =>
        els
          .map((e) => e.getBoundingClientRect())
          .filter((r) => r.width > 0)
          .map((r) => [Math.round(r.width), Math.round(r.height)]),
      );
      expect(points.length).toBeGreaterThan(5);
      for (const p of points) expect(p).toEqual([44, 44]);
    });
  });
}

// 768 px compris : avant le masquage, « Île-de-France » et « Grand Est » s'y recouvraient (de 500 à 1024 px).
for (const largeur of [320, 390, 768, 1440]) {
  test.describe(`avant l'arrivée du zoom, à ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: 900 }, javaScriptEnabled: false });

    test("démonstration, carte par région : aucun nom n'en recouvre un autre, les liens restent nommés", async ({
      page,
    }) => {
      await page.goto(DEMO, { waitUntil: "domcontentloaded" });
      const carte = page.locator('[data-demo="apporteurs"] figure');
      await expect(carte.locator("[data-calque]")).toBeVisible();
      await expect(carte.locator("[data-zoom-pret]")).toHaveCount(0);
      expect((await mesurerNoms(carte)).recouvrements).toEqual([]);
      const nom = /^Auvergne-Rhône-Alpes : /;
      const point = carte.locator('.pt[data-point="auvergne-rhone-alpes"]');
      // À la souris le lien, au doigt le bouton radio de la petite fiche : l'un des deux porte toujours le nom lu.
      await expect(
        point.getByRole("link", { name: nom }).or(point.getByRole("radio", { name: nom })),
      ).toHaveCount(1);
    });
  });
}

/** « Guadeloupe » fait 93 à 97 px selon le rendu des lettres : chaque colonne garde au moins 12 px de marge. */
const COLONNE_OUTRE_MER_MIN = 109;

/** Largeurs de la demande, plus celles qui entourent un changement de nombre de colonnes (carte de 372, 640, 900 et 980 px). */
const LARGEURS_OUTRE_MER = [
  320, 360, 390, 412, 430, 639, 640, 680, 768, 900, 940, 960, 1024, 1060, 1280, 1440, 1920,
];

for (const url of [
  "/fr",
  "/fr/a-propos",
  "/fr/equipe",
  "/fr/journee-ia",
  "/fr/catalogue",
  "/fr/sites-web-augmentes",
  DEMO,
]) {
  test(`${url} : aucun nom d'outre-mer coupé, de 320 à 1920 px`, async ({ page }) => {
    await aller(page, url);
    const listes = page.locator("[data-carte-france-unique] .cfu-om > ul");
    // La démonstration porte toujours l'encart : la mesure ne peut pas être vide partout.
    if (url === DEMO) expect(await listes.count()).toBeGreaterThan(0);
    test.skip((await listes.count()) === 0, "page servie sans encart d'outre-mer : rien à mesurer");
    await page.evaluate(() => document.fonts.ready);
    for (const largeur of LARGEURS_OUTRE_MER) {
      await page.setViewportSize({ width: largeur, height: 900 });
      const defauts = await listes.evaluateAll(
        (uls, colonneMin) =>
          uls.flatMap((ul) => {
            const carte = ul.closest("[data-carte-france-unique]")!.getBoundingClientRect();
            const cadre = ul.getBoundingClientRect();
            const noms = [...ul.querySelectorAll<HTMLElement>(".cfu-om-nom")].flatMap((e) => {
              const texte = document.createRange();
              texte.selectNodeContents(e);
              const lignes = new Set([...texte.getClientRects()].map((r) => Math.round(r.top)))
                .size;
              const permises = e.textContent === "La Réunion" ? 2 : 1;
              return lignes > permises || e.scrollWidth > e.clientWidth
                ? [`${e.textContent} : ${lignes} ligne(s), ${e.scrollWidth}/${e.clientWidth} px`]
                : [];
            });
            const colonne = ul.querySelector("li")!.getBoundingClientRect().width;
            if (colonne < colonneMin) noms.push(`colonne de ${colonne.toFixed(1)} px`);
            const dessins = [...ul.querySelectorAll("svg")].map(
              (e) => e.getBoundingClientRect().width,
            );
            if (Math.max(...dessins) - Math.min(...dessins) > 0.5)
              noms.push("silhouettes de tailles différentes");
            if (cadre.left < carte.left || cadre.right > carte.right || cadre.bottom > carte.bottom)
              noms.push("l'encart déborde de la carte");
            return noms;
          }),
        COLONNE_OUTRE_MER_MIN,
      );
      expect(defauts, `à ${largeur} px`).toEqual([]);
    }
  });
}
