/**
 * Carte de France de référence : le zoom mesuré À L'ÉCRAN, sur la page de démonstration interne
 * `/fr/design/carte` (fiches fictives, aucune base). En 1440 px et en 390 px : vue d'ensemble, ×2, ×4, ×8 sur
 * Lyon, puis retour. Mesures :
 *  1. l'épaisseur du contour, la taille des grains de la trame et celle des points ne changent pas de ×1 à ×8 ;
 *     le contour est LU SUR UNE CAPTURE D'ÉCRAN (2 px à chaque palier), pas déduit d'une formule : ce test-là
 *     tourne sur Chromium, Firefox et WebKit ;
 *  2. après « Recentrer », la transformation du calque est exactement l'identité ;
 *  3. aucun débordement horizontal à 390 px (à ×1 comme à ×8) ;
 *  4. la molette sans Ctrl fait défiler la page (la carte ne la piège pas) et un voile dit comment zoomer.
 * Les captures (JPEG) vont dans `CAPTURES_CARTE` (défaut : `test-results/carte-v2`).
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";

const DOSSIER = process.env["CAPTURES_CARTE"] ?? join("test-results", "carte-v2");
/** Lyon dans le repère du tracé (1000 × 962). */
const LYON = { x: 660, y: 560 };

/** Les parcours à la molette et les captures sont calibrés sur Chromium ; la mesure du contour, elle, ne l'est pas. */
const chromiumSeulement = (moteur: string) =>
  test.skip(moteur !== "chromium", "parcours à la molette et captures calibrés sur Chromium");

async function ouvrir(page: Page, largeur: number, hauteur: number) {
  await page.setViewportSize({ width: largeur, height: hauteur });
  const reponse = await page.goto("/fr/design/carte", { waitUntil: "domcontentloaded" });
  expect(reponse?.status()).toBe(200);
  await page
    .getByRole("button", { name: "Refuser" })
    .click({ timeout: 4000 })
    .catch(() => undefined);
  const panneau = page.locator('[data-demo="personnes"] [data-carte-france-unique]');
  await expect(panneau).toBeVisible();
  // Le panneau sous l'en-tête collant ; l'îlot de zoom arrive à l'approche de la carte.
  await panneau.evaluate((e) => window.scrollBy(0, e.getBoundingClientRect().top - 84));
  await expect(panneau.locator('[data-action="plus"]')).toBeVisible({ timeout: 20_000 });
  return panneau;
}

interface Mesure {
  transformation: string;
  k: number;
  contourPx: number;
  grainPx: number;
  pointPx: number;
  niveau: string;
  trameVisible: string;
}

/** Ce que l'écran montre : tailles réelles en pixels CSS, quel que soit le zoom. */
async function mesurer(panneau: Locator): Promise<Mesure> {
  return panneau.locator("[data-cadre-carte]").evaluate((scene) => {
    const calque = scene.querySelector<HTMLElement>("[data-calque]")!;
    const transformation = getComputedStyle(calque).transform;
    const k = transformation === "none" ? 1 : new DOMMatrixReadOnly(transformation).a;
    // Contour, d'après le style calculé (contrôle rapide ; la mesure réelle est dans le test « lu sur capture ») :
    // épaisseur en unités du tracé × échelle du dessin × échelle du calque.
    const contour = scene.querySelector<SVGPathElement>("[data-contour]")!;
    const contourPx =
      parseFloat(getComputedStyle(contour).strokeWidth) * (calque.offsetWidth / 1000) * k;
    // Grain de la trame visible : rayon (unités du tracé) × sa contre-échelle × échelle du SVG × échelle du calque.
    const niveau = (scene as HTMLElement).dataset["niveau"] ?? "1";
    const trame = scene.querySelector<SVGElement>(`[data-trame="${niveau}"]`)!;
    const motif = scene.querySelector(
      (trame.getAttribute("fill") ?? "").replace(/^url\(|\)$/g, ""),
    )!;
    const grain = motif.querySelector<SVGCircleElement>("circle")!;
    const t = getComputedStyle(grain).transform;
    const contre = t === "none" ? 1 : new DOMMatrixReadOnly(t).a;
    const unite = calque.offsetWidth / 1000;
    const grainPx = 2 * grain.r.baseVal.value * contre * unite * k;
    // Point d'une personne : la boîte réellement dessinée de sa marque.
    const marque = scene.querySelector('.pt[data-point="demo-paul"] .dot.souris .mk')!;
    const pointPx = marque.getBoundingClientRect().width;
    return {
      transformation,
      k,
      contourPx,
      grainPx,
      pointPx,
      niveau,
      trameVisible: getComputedStyle(trame).opacity,
    };
  });
}

/** Position à l'écran d'un point du tracé, dans la vue courante. */
async function ecran(panneau: Locator, p: { x: number; y: number }) {
  return panneau.locator("[data-calque]").evaluate((calque, q) => {
    const r = calque.getBoundingClientRect();
    return { x: r.left + (q.x / 1000) * r.width, y: r.top + (q.y / 962) * r.height };
  }, p);
}

async function attendreZoom(panneau: Locator, k: number) {
  await expect.poll(async () => (await mesurer(panneau)).k, { timeout: 5000 }).toBeCloseTo(k, 2);
  // Les points qui se scindent ou se regroupent arrivent à leur place 250 ms plus tard.
  await panneau.page().waitForTimeout(450);
}

/**
 * Un tronçon du contour, droit sur 30 unités du tracé, presque vertical et sans autre trait à moins de 40 unités :
 * on peut y lire l'épaisseur du trait sur une ligne horizontale de pixels. `cos` corrige sa légère inclinaison.
 */
async function tronconDroit(panneau: Locator) {
  return panneau.locator("[data-contour]").evaluate((el) => {
    const trace = el as SVGPathElement;
    const total = trace.getTotalLength();
    const pts: { x: number; y: number }[] = [];
    for (let s = 0; s <= total; s += 1) {
      const p = trace.getPointAtLength(s);
      pts.push({ x: p.x, y: p.y });
    }
    const LONG = 30;
    let choix: { x: number; y: number; cos: number } | null = null;
    for (let i = 0; i + LONG < pts.length; i += 1) {
      const a = pts[i]!;
      const b = pts[i + LONG]!;
      const corde = Math.hypot(b.x - a.x, b.y - a.y);
      // Droit : la corde a la longueur du chemin. Presque vertical : au plus 12° d'inclinaison.
      if (corde < LONG - 0.01) continue;
      const cos = Math.abs(b.y - a.y) / corde;
      if (cos < 0.978) continue;
      const m = pts[i + LONG / 2]!;
      const voisin = pts.some(
        (q, j) =>
          (j < i - 8 || j > i + LONG + 8) && Math.abs(q.y - m.y) < 8 && Math.abs(q.x - m.x) < 40,
      );
      if (voisin || (choix && cos <= choix.cos)) continue;
      // Rien de cliquable par-dessus (point d'une personne, commandes) : le double-clic doit atteindre la carte.
      const r = trace.ownerSVGElement!.getBoundingClientRect();
      const dessus = document.elementFromPoint(
        r.left + (m.x / 1000) * r.width,
        r.top + (m.y / 962) * r.height,
      );
      if (!dessus || dessus.closest("a, button, .pt, .cfu-ui")) continue;
      choix = { x: m.x, y: m.y, cos };
    }
    return choix;
  });
}

/**
 * Épaisseur RÉELLE du contour, lue sur une capture d'écran : seul le contour reste dessiné, blanc sur noir ; la
 * somme des couvertures de pixels le long d'une ligne qui le traverse donne son épaisseur, en pixels CSS.
 */
async function epaisseurContourALEcran(
  page: Page,
  panneau: Locator,
  troncon: { x: number; y: number; cos: number },
): Promise<number> {
  const voile = await page.addStyleTag({
    content: `[data-mesure-contour] [data-calque] *{visibility:hidden!important}
[data-mesure-contour] [data-calque]>svg,[data-mesure-contour] [data-contour]{visibility:visible!important}
[data-mesure-contour] [data-contour]{stroke:#fff!important;stroke-opacity:1!important;fill:none!important}
[data-mesure-contour],[data-mesure-contour] *{background:#000!important;background-image:none!important}
[data-mesure-contour] .cfu-grille::before{content:none!important}
[data-mesure-contour] :is(.cfu-tete,.cfu-infos,.cfu-om,.cfu-ui){visibility:hidden!important}`,
  });
  await panneau.evaluate((e) => e.setAttribute("data-mesure-contour", ""));
  try {
    const centre = await ecran(panneau, troncon);
    const demi = 6;
    const image = await page.screenshot({
      type: "png",
      animations: "disabled",
      clip: {
        x: Math.round(centre.x) - demi,
        y: Math.round(centre.y) - 1,
        width: 2 * demi,
        height: 2,
      },
    });
    const { data, info } = await sharp(image).raw().toBuffer({ resolveWithObject: true });
    let couverture = 0;
    for (let i = 0; i < info.width * info.height; i += 1)
      couverture += data[i * info.channels + 1]! / 255;
    // Pixels de la capture → pixels CSS (densité de l'écran), puis correction de l'inclinaison du tronçon.
    const densite = info.width / (2 * demi);
    return (couverture / info.height / densite) * troncon.cos;
  } finally {
    await panneau.evaluate((e) => e.removeAttribute("data-mesure-contour"));
    await voile.evaluate((e) => (e as HTMLElement).remove());
  }
}

async function capturer(page: Page, nom: string) {
  mkdirSync(DOSSIER, { recursive: true });
  await page.screenshot({ path: join(DOSSIER, `${nom}.jpg`), type: "jpeg", quality: 88 });
}

const ECRANS = [
  { nom: "1440", largeur: 1440, hauteur: 900 },
  { nom: "390", largeur: 390, hauteur: 844 },
];

// Tous moteurs (Chromium, Firefox, WebKit) : le zoom se fait au double-clic, le même partout.
for (const ecranTest of ECRANS) {
  test(`contour à ${ecranTest.nom} px : 2 px à l'écran à ×1, ×2, ×4 et ×8, lu sur capture`, async ({
    page,
  }) => {
    const panneau = await ouvrir(page, ecranTest.largeur, ecranTest.hauteur);
    const troncon = await tronconDroit(panneau);
    expect(troncon, "un tronçon droit et isolé du contour").not.toBeNull();
    // Un seul mécanisme : la feuille. Aucun `vector-effect` sur le contour de la scène.
    expect(await panneau.locator("[data-contour]").getAttribute("vector-effect")).toBeNull();
    const lues: Record<string, number> = {};
    lues["×1"] = await epaisseurContourALEcran(page, panneau, troncon!);
    for (const k of [2, 4, 8]) {
      const cible = await ecran(panneau, troncon!);
      await page.mouse.dblclick(cible.x, cible.y);
      await attendreZoom(panneau, k);
      // Zoom ancré : le tronçon est resté sous le curseur, donc dans l'écran.
      const apres = await ecran(panneau, troncon!);
      expect(Math.abs(apres.x - cible.x)).toBeLessThan(1.5);
      expect(Math.abs(apres.y - cible.y)).toBeLessThan(1.5);
      await page.mouse.move(2, 2);
      lues[`×${k}`] = await epaisseurContourALEcran(page, panneau, troncon!);
    }
    test.info().annotations.push({
      type: "contour mesuré (px à l'écran)",
      description: Object.entries(lues)
        .map(([palier, px]) => `${palier} : ${px.toFixed(2)}`)
        .join(" · "),
    });
    console.warn(
      `[contour] ${test.info().project.name} ${ecranTest.nom} px → ` +
        Object.entries(lues)
          .map(([palier, px]) => `${palier} ${px.toFixed(2)} px`)
          .join(", "),
    );
    for (const [palier, px] of Object.entries(lues)) {
      expect(px, `contour à ${palier}`).toBeGreaterThan(1.8);
      expect(px, `contour à ${palier}`).toBeLessThan(2.2);
    }
  });
}

for (const ecranTest of ECRANS) {
  test(`carte de référence à ${ecranTest.nom} px : ×1, ×2, ×4, ×8 sur Lyon, puis retour exact`, async ({
    page,
    browserName,
  }) => {
    chromiumSeulement(browserName);
    const panneau = await ouvrir(page, ecranTest.largeur, ecranTest.hauteur);
    const scene = panneau.locator("[data-cadre-carte]");
    const debordement = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );

    // Les noms se rangent (sans chevauchement) juste après l'arrivée de l'îlot.
    await page.waitForTimeout(600);
    const repos = await mesurer(panneau);
    expect(repos.transformation).toBe("none");
    expect(repos.niveau).toBe("1");
    expect(await debordement()).toBeLessThanOrEqual(0);
    await capturer(page, `${ecranTest.nom}-1-vue-ensemble`);

    // Format : large à l'ordinateur (16/9, France d'au moins 560 px de haut), environ carré en mobile.
    const boite = (await scene.boundingBox())!;
    const france = (await panneau.locator("[data-calque]").boundingBox())!;
    if (ecranTest.largeur >= 1000) {
      expect(boite.width / boite.height).toBeCloseTo(16 / 9, 1);
      expect(boite.width).toBeLessThanOrEqual(1280);
      expect(france.height).toBeGreaterThanOrEqual(560);
    } else {
      expect(boite.width / boite.height).toBeGreaterThan(0.85);
      expect(boite.width / boite.height).toBeLessThan(1.1);
      expect(boite.width).toBeGreaterThanOrEqual(ecranTest.largeur - 40);
    }
    // Commandes : trois boutons de 44 px, en bas à droite de la scène.
    for (const action of ["plus", "moins", "recentrer"]) {
      const b = (await panneau.locator(`[data-action="${action}"]`).boundingBox())!;
      expect(Math.round(b.width)).toBe(44);
      expect(Math.round(b.height)).toBe(44);
      expect(b.x + b.width).toBeLessThanOrEqual(boite.x + boite.width);
      expect(b.y).toBeGreaterThan(boite.y + boite.height / 2);
    }

    // ×2, ×4, ×8 : Ctrl + molette, le curseur sur Lyon ; Lyon reste sous le curseur (zoom ancré).
    for (const k of [2, 4, 8]) {
      const cible = await ecran(panneau, LYON);
      await page.mouse.move(cible.x, cible.y);
      await page.keyboard.down("Control");
      await page.mouse.wheel(0, -120);
      await page.keyboard.up("Control");
      await attendreZoom(panneau, k);
      const apres = await ecran(panneau, LYON);
      expect(Math.abs(apres.x - cible.x)).toBeLessThan(1.5);
      expect(Math.abs(apres.y - cible.y)).toBeLessThan(1.5);
      // Le curseur quitte la carte : aucune petite fiche ouverte sur la capture.
      await page.mouse.move(boite.x + boite.width - 6, boite.y + 6);
      await page.waitForTimeout(250);

      const m = await mesurer(panneau);
      expect(m.niveau).toBe(String(k));
      // (1) Net : mêmes tailles à l'écran qu'à la vue d'ensemble.
      expect(m.contourPx).toBeCloseTo(repos.contourPx, 1);
      expect(m.grainPx).toBeCloseTo(repos.grainPx, 1);
      expect(m.pointPx).toBeCloseTo(repos.pointPx, 0);
      await expect(panneau.locator("[data-niveau-affiche]")).toHaveText(`×${k}`);
      // (3) Rien ne déborde, même zoomé.
      expect(await debordement()).toBeLessThanOrEqual(0);
      await capturer(page, `${ecranTest.nom}-${k === 2 ? 2 : k === 4 ? 3 : 4}-zoom-x${k}-lyon`);
    }
    await expect(panneau.locator('[data-action="plus"]')).toBeDisabled();
    // Lyon est nommé à l'écran quand on y est.
    await expect(scene.locator("[data-vu]").filter({ hasText: "Lyon" }).first()).toBeVisible();

    // (2) Recentrer : l'identité, exactement.
    await panneau.locator('[data-action="recentrer"]').click();
    await expect
      .poll(async () => (await mesurer(panneau)).transformation, { timeout: 5000 })
      .toBe("none");
    await page.waitForTimeout(450);
    const retour = await mesurer(panneau);
    expect(retour.k).toBe(1);
    expect(retour.contourPx).toBeCloseTo(repos.contourPx, 3);
    const franceRetour = (await panneau.locator("[data-calque]").boundingBox())!;
    expect(franceRetour).toEqual(france);
    await expect(panneau.locator('[data-action="recentrer"]')).toBeDisabled();
    await capturer(page, `${ecranTest.nom}-5-retour-vue-ensemble`);
  });
}

test("la molette sans Ctrl fait défiler la page ; avec Ctrl elle zoome sous le curseur", async ({
  page,
  browserName,
}) => {
  chromiumSeulement(browserName);
  const panneau = await ouvrir(page, 1440, 900);
  const scene = panneau.locator("[data-cadre-carte]");
  const boite = (await scene.boundingBox())!;
  await page.mouse.move(boite.x + boite.width * 0.7, boite.y + boite.height * 0.5);
  const avant = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, 240);
  // (4) La page a défilé, la carte n'a pas bougé. Le voile n'est PAS là pendant le défilement ; il arrive quand
  // la molette s'est tue, parce que le curseur est resté sur la carte.
  expect(await scene.locator("[data-voile][data-vu]").count()).toBe(0);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(avant + 100);
  expect((await mesurer(panneau)).transformation).toBe("none");
  await expect(scene.locator("[data-voile][data-vu]")).toHaveText(
    /(Ctrl|⌘) \+ molette pour zoomer/,
  );
  // Une seule fois par passage : la molette suivante ne le fait pas revenir.
  await expect(scene.locator("[data-voile][data-vu]")).toHaveCount(0, { timeout: 4000 });
  await page.mouse.wheel(0, 40);
  await page.waitForTimeout(700);
  expect(await scene.locator("[data-voile][data-vu]").count()).toBe(0);

  await panneau.evaluate((e) => window.scrollBy(0, e.getBoundingClientRect().top - 84));
  const repere = await page.evaluate(() => window.scrollY);
  const b2 = (await scene.boundingBox())!;
  await page.mouse.move(b2.x + b2.width * 0.7, b2.y + b2.height * 0.5);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -120);
  await page.keyboard.up("Control");
  await attendreZoom(panneau, 2);
  expect(await page.evaluate(() => window.scrollY)).toBe(repere);

  // Dézoom : retour propre au centre, sans glissement latéral (transformation = identité).
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, 120);
  await page.keyboard.up("Control");
  await expect
    .poll(async () => (await mesurer(panneau)).transformation, { timeout: 5000 })
    .toBe("none");
});

test("simple défilement de la page à la molette : le voile ne clignote jamais", async ({
  page,
  browserName,
}) => {
  chromiumSeulement(browserName);
  const panneau = await ouvrir(page, 1440, 900);
  const scene = panneau.locator("[data-cadre-carte]");
  // Le voile est observé en continu : toute apparition est comptée, même brève.
  await scene.locator("[data-voile]").evaluate((voile) => {
    const w = window as unknown as { apparitionsVoile: number };
    w.apparitionsVoile = 0;
    new MutationObserver(() => {
      if (voile.hasAttribute("data-vu")) w.apparitionsVoile += 1;
    }).observe(voile, { attributes: true, attributeFilter: ["data-vu"] });
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.move(1000, 450);
  // La page défile d'un trait : la carte passe sous le curseur, puis sort de l'écran.
  for (let i = 0; i < 30; i += 1) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(40);
  }
  const boite = (await scene.boundingBox())!;
  expect(boite.y + boite.height, "la carte est sortie de l'écran").toBeLessThan(450);
  await page.waitForTimeout(900);
  expect(
    await page.evaluate(() => (window as unknown as { apparitionsVoile: number }).apparitionsVoile),
  ).toBe(0);
});

test("clavier, pastilles et double-clic : + − 0, une pastille cadre son groupe", async ({
  page,
  browserName,
}) => {
  chromiumSeulement(browserName);
  const panneau = await ouvrir(page, 1440, 900);
  const scene = panneau.locator("[data-cadre-carte]");
  // Le cadre n'a pas de focus propre : les touches remontent des boutons de la carte.
  await scene.getByRole("button", { name: "Zoomer", exact: true }).focus();
  await page.keyboard.press("+");
  await attendreZoom(panneau, 2);
  // Les groupes de villes voisines sont des pastilles numérotées, à taille constante (44 px).
  const pastille = scene.locator(".cfu-groupe:not([data-inactif]) button[data-pastille]").first();
  await expect(pastille).toBeVisible();
  const b = (await pastille.boundingBox())!;
  expect(Math.round(b.width)).toBe(44);
  await pastille.click();
  await expect.poll(async () => (await mesurer(panneau)).k, { timeout: 5000 }).toBeGreaterThan(2);
  await scene.getByRole("button", { name: "Dézoomer" }).focus();
  await page.keyboard.press("0");
  await expect
    .poll(async () => (await mesurer(panneau)).transformation, { timeout: 5000 })
    .toBe("none");

  // Double-clic sur le fond de la carte : palier suivant, sous le point visé.
  const vide = await ecran(panneau, { x: 430, y: 520 });
  await page.mouse.dblclick(vide.x, vide.y);
  await attendreZoom(panneau, 2);
  const apres = await ecran(panneau, { x: 430, y: 520 });
  expect(Math.abs(apres.x - vide.x)).toBeLessThan(1.5);
  expect(Math.abs(apres.y - vide.y)).toBeLessThan(1.5);
});

// Accueil : la carte en place dans sa section (`Corps.tsx`, bande `#france`), et non sur la page de démonstration.
for (const ecranTest of [...ECRANS].reverse()) {
  test(`accueil à ${ecranTest.nom} px : titre au-dessus de la carte, carte large, rien ne déborde`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: ecranTest.largeur, height: ecranTest.hauteur });
    const reponse = await page.goto("/fr", { waitUntil: "domcontentloaded" });
    expect(reponse?.status()).toBe(200);
    const figure = page.locator("#france figure[data-carte-france-unique]");
    await expect(figure).toHaveCount(1);
    await figure.scrollIntoViewIfNeeded();
    await expect(figure).toBeVisible();

    // Une seule lecture pour les trois boîtes : un défilement entre deux mesures ne les décale pas.
    const m = await page.evaluate(() => {
      const boite = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const carte = boite("#france figure[data-carte-france-unique]");
      return {
        hautTitre: boite("#t-france").top,
        hautCarte: carte.top,
        largeurCarte: carte.width,
        largeurBande: boite("#france .in").width,
        largeurPage: document.documentElement.scrollWidth,
        largeurFenetre: window.innerWidth,
      };
    });
    expect(m.hautTitre, "le titre est au-dessus de la carte").toBeLessThan(m.hautCarte);
    if (ecranTest.largeur >= 1000)
      expect(m.largeurCarte, "la carte occupe la bande").toBeGreaterThanOrEqual(
        0.8 * m.largeurBande,
      );
    else
      expect(m.largeurPage, "aucun débordement horizontal").toBeLessThanOrEqual(m.largeurFenetre);
  });
}
