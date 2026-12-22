/**
 * Contrôle À L'ÉCRAN de la carte de référence (`CarteFranceUnique`) sur la page de démonstration interne
 * (`/fr/design/carte-reference`, fiches fictives, servie seulement avec `CARTE_DEMO=1`).
 *
 * À 1440 px et à 390 px : vue d'ensemble, ×2, ×4, ×8 sur Lyon, puis retour à la vue d'ensemble, avec une capture
 * JPEG à chaque étape. Et quatre mesures :
 *  1. l'épaisseur du contour et la taille des points (trame et repères) à l'écran ne changent pas de ×1 à ×8 ;
 *  2. après « Recentrer », la transformation est exactement l'identité (et chaque point est revenu à sa place) ;
 *  3. aucun débordement horizontal à 390 px, à aucune étape ;
 *  4. la molette sans Ctrl fait défiler la page (et ne zoome pas).
 * Les épaisseurs sont mesurées sur les PIXELS de la capture, pas sur les styles déclarés.
 *
 * Hors CI : `pnpm exec playwright test -c playwright.carte.config.ts`.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

const DOSSIER = process.env["CAPTURES_CARTE"] ?? "test-results/carte-reference";
const URL_DEMO = "/fr/design/carte-reference";
/** Lyon, dans le repère du tracé (1000 × 962). */
const LYON = { x: 639, y: 533 };

type Rvb = [number, number, number];
interface Image {
  data: Buffer;
  l: number;
  h: number;
}

async function pixels(page: Page): Promise<Image> {
  const png = await page.screenshot({ type: "png" });
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, l: info.width, h: info.height };
}

const pixel = (img: Image, x: number, y: number): Rvb => {
  const i = (Math.round(y) * img.l + Math.round(x)) * 3;
  return [img.data[i] ?? 0, img.data[i + 1] ?? 0, img.data[i + 2] ?? 0];
};
const ecart = (a: Rvb, b: Rvb): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Couleur calculée d'une valeur CSS (jeton), lue dans la page. */
async function couleur(page: Page, valeur: string): Promise<Rvb> {
  return page.evaluate((v) => {
    const el = document.createElement("canvas");
    el.width = el.height = 1;
    const sonde = document.createElement("span");
    sonde.style.color = v;
    document.querySelector("[data-carte-france-unique]")!.append(sonde);
    const ctx = el.getContext("2d")!;
    ctx.fillStyle = getComputedStyle(sonde).color;
    sonde.remove();
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2]] as [number, number, number];
  }, valeur);
}

async function ouvrir(page: Page, largeur: number, hauteur: number): Promise<void> {
  await page.setViewportSize({ width: largeur, height: hauteur });
  await page.goto(URL_DEMO, { waitUntil: "networkidle" });
  const refuser = page.getByRole("button", { name: "Refuser" });
  if (await refuser.count()) await refuser.first().click();
  await page.evaluate((mobile) => {
    const f = document.querySelector("[data-carte-france-unique]")!;
    window.scrollTo(0, f.getBoundingClientRect().top + window.scrollY - (mobile ? 84 : 96));
  }, largeur < 600);
  // L'îlot de zoom est chargé en différé, à l'arrivée de la carte dans l'écran.
  await page.locator("[data-zoom-carte]").waitFor({ state: "attached" });
  await repos(page);
}

/** Attend que la vue soit posée (fin de l'animation et des fondus). */
async function repos(page: Page): Promise<void> {
  await page.waitForFunction(
    () => document.querySelector<HTMLElement>("[data-zone-carte]")?.dataset["zoomEtat"] === "repos",
  );
  await page.waitForTimeout(420);
}

const zoom = (page: Page): Promise<number> =>
  page.evaluate(() =>
    Number(document.querySelector<HTMLElement>("[data-zone-carte]")!.dataset["zoom"]),
  );

/** Position à l'écran d'un point du tracé, dans la vue courante. */
const versEcran = (page: Page, p: { x: number; y: number }) =>
  page.evaluate((q) => {
    const svg = document.querySelector<SVGSVGElement>("[data-cadre-carte] svg")!;
    const m = svg.getScreenCTM()!;
    return { x: m.a * q.x + m.e, y: m.d * q.y + m.f };
  }, p);

/**
 * Le point d'écran (pixels ENTIERS : la molette ne connaît pas les fractions) le plus proche d'un point du tracé,
 * et le point du tracé qui se trouve exactement dessous : c'est lui qui doit rester immobile pendant le zoom.
 */
async function ancreSur(page: Page, p: { x: number; y: number }) {
  return page.evaluate((q) => {
    const svg = document.querySelector<SVGSVGElement>("[data-cadre-carte] svg")!;
    const m = svg.getScreenCTM()!;
    const ecran = { x: Math.round(m.a * q.x + m.e), y: Math.round(m.d * q.y + m.f) };
    return { ecran, trace: { x: (ecran.x - m.e) / m.a, y: (ecran.y - m.f) / m.d } };
  }, p);
}

/** Un cran de molette avec Ctrl, le curseur posé sur un point de l'écran : zoom d'un palier, ancré sous le curseur. */
async function cranCtrl(page: Page, ou: { x: number; y: number }, sens: 1 | -1): Promise<void> {
  await page.mouse.move(ou.x, ou.y);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, sens > 0 ? -100 : 100);
  await page.keyboard.up("Control");
  await page.waitForTimeout(60);
  await repos(page);
}

async function capture(page: Page, nom: string): Promise<void> {
  mkdirSync(DOSSIER, { recursive: true });
  // Le curseur hors de la carte : aucune info-bulle, aucun survol dans la capture.
  await page.mouse.move(2, 2);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(DOSSIER, `${nom}.jpg`), type: "jpeg", quality: 88 });
}

/**
 * Un point du contour où le tracé est droit sur une grande longueur : la côte des Landes, rectiligne du nord au
 * sud. À 390 px, 5 px d'écran valent 14 unités du tracé : il faut un segment droit bien plus long que cela, sinon
 * la perpendiculaire croise un autre morceau de côte et la mesure à ×1 est fausse.
 */
async function pointDuContour(page: Page) {
  return page.evaluate(() => {
    const trace = document.querySelector<SVGPathElement>("[data-cadre-carte] [data-contour]")!;
    const total = trace.getTotalLength();
    const DEMI = 36;
    let meilleur = { x: 0, y: 0, nx: 0, ny: 0, score: Infinity };
    for (let s = DEMI + 4; s < total - DEMI - 4; s += 3) {
      const p = trace.getPointAtLength(s);
      if (p.x < 200 || p.x > 320 || p.y < 590 || p.y > 730) continue;
      const a = trace.getPointAtLength(s - DEMI);
      const b = trace.getPointAtLength(s + DEMI);
      const corde = Math.hypot(b.x - a.x, b.y - a.y);
      if (corde < 2 * DEMI - 6) continue; // le tracé tourne : pas un segment droit
      const tx = (b.x - a.x) / corde;
      const ty = (b.y - a.y) / corde;
      // Plus grand écart du tracé à la corde, sur tout le segment : nul sur un segment droit.
      let fleche = 0;
      for (let u = -DEMI; u <= DEMI; u += 6) {
        const q = trace.getPointAtLength(s + u);
        fleche = Math.max(fleche, Math.abs((q.x - a.x) * ty - (q.y - a.y) * tx));
      }
      if (fleche < meilleur.score) meilleur = { x: p.x, y: p.y, nx: -ty, ny: tx, score: fleche };
    }
    return meilleur;
  });
}

/**
 * Épaisseur du contour à l'écran (pixels), mesurée sur la capture le long de la perpendiculaire au trait.
 * Chaque échantillon compte pour la part d'or qu'il contient (anticrénelage compris) : 0 s'il a la couleur du
 * fond de son côté (le panneau dehors, la silhouette dedans), 1 s'il est de l'or plein.
 */
async function epaisseurContour(
  page: Page,
  point: { x: number; y: number; nx: number; ny: number },
  or: Rvb,
  dedans: Rvb,
): Promise<number> {
  const img = await pixels(page);
  const c = await versEcran(page, point);
  const en = (t: number) => pixel(img, c.x + point.nx * t, c.y + point.ny * t);
  // De quel côté est la silhouette ? Celui dont la couleur, à 4,5 px du trait, est la plus proche de son fond.
  const dedansPositif = ecart(en(4.5), dedans) < ecart(en(-4.5), dedans);
  const dehors = en(dedansPositif ? -4.5 : 4.5);
  const PAS = 0.1;
  let somme = 0;
  for (let t = -3.5; t <= 3.5; t += PAS) {
    const fond = t > 0 === dedansPositif ? dedans : dehors;
    somme += Math.min(1, Math.max(0, 1 - ecart(en(t), or) / ecart(fond, or))) * PAS;
  }
  return somme;
}

/** Surface à l'écran (pixels carrés) d'un point de la trame, autour d'un nœud de la trame. */
async function surfaceGrain(
  page: Page,
  noeud: { x: number; y: number },
  fond: Rvb,
  rayonFenetre: number,
): Promise<number> {
  const img = await pixels(page);
  const c = await versEcran(page, noeud);
  let somme = 0;
  for (let dy = -rayonFenetre; dy <= rayonFenetre; dy++) {
    for (let dx = -rayonFenetre; dx <= rayonFenetre; dx++) {
      const p = pixel(img, c.x + dx, c.y + dy);
      somme += Math.min(1, ecart(p, fond) / 90);
    }
  }
  return somme;
}

interface Etat {
  transform: string;
  calcule: string;
  points: Record<string, string>;
}
const etatDuCalque = (page: Page): Promise<Etat> =>
  page.evaluate(() => {
    const c = document.querySelector<HTMLElement>("[data-cadre-carte]")!;
    const points: Record<string, string> = {};
    for (const el of c.querySelectorAll<HTMLElement>(".pt[data-point], .pt[data-siege]")) {
      const r = el.getBoundingClientRect();
      const base = c.getBoundingClientRect();
      points[el.dataset["point"] ?? "siege"] =
        `${(r.left - base.left).toFixed(1)},${(r.top - base.top).toFixed(1)}`;
    }
    return { transform: c.style.transform, calcule: getComputedStyle(c).transform, points };
  });

const sansDebordement = async (page: Page): Promise<void> => {
  const { large, ecran } = await page.evaluate(() => ({
    large: document.documentElement.scrollWidth,
    ecran: window.innerWidth,
  }));
  expect(large, "aucun débordement horizontal").toBeLessThanOrEqual(ecran);
};

for (const [largeur, hauteur] of [
  [1440, 900],
  [390, 844],
] as const) {
  test.describe(`carte de référence à ${largeur} px`, () => {
    test(`vue d'ensemble, ×2, ×4, ×8 sur Lyon, retour : contour et points à taille constante, identité au retour`, async ({
      page,
    }) => {
      await ouvrir(page, largeur, hauteur);
      const or = await couleur(page, "var(--s, var(--color-pep-or))");
      const fond = await couleur(
        page,
        "color-mix(in srgb, var(--v, var(--color-pep-prune)) 35%, var(--color-mocha))",
      );
      const avant = await etatDuCalque(page);
      expect(avant.transform).toBe("");
      expect(avant.calcule).toBe("none");
      await sansDebordement(page);

      // Format : large à l'ordinateur (France d'au moins 560 px de haut), pleine largeur au téléphone.
      const boites = await page.evaluate(() => {
        const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        const p = r(".cfu-vue");
        const c = r("[data-cadre-carte]");
        const cmd = r(".cfu-cmd");
        const z = r("[data-zone-carte]");
        return {
          panneau: { l: p.width, h: p.height },
          calque: { l: c.width, h: c.height, gauche: c.left },
          commandes: { droite: z.right - cmd.right, bas: z.bottom - cmd.bottom, h: cmd.height },
          boutons: [...document.querySelectorAll(".cfu-btn")].map((b) => {
            const q = b.getBoundingClientRect();
            return Math.min(q.width, q.height);
          }),
        };
      });
      if (largeur >= 1000) {
        expect(boites.panneau.l / boites.panneau.h).toBeGreaterThan(1.6);
        expect(boites.panneau.l / boites.panneau.h).toBeLessThan(1.85);
        expect(boites.calque.h).toBeGreaterThanOrEqual(560);
        expect(boites.calque.gauche).toBeGreaterThan(largeur * 0.3); // la France est à droite
      } else {
        expect(boites.calque.l).toBeGreaterThan(largeur - 40); // la carte prend toute la largeur
        expect(boites.calque.l / boites.calque.h).toBeGreaterThan(0.95);
        expect(boites.calque.l / boites.calque.h).toBeLessThan(1.1);
      }
      // Commandes en bas à droite, cibles de 44 px.
      expect(boites.commandes.droite).toBeLessThan(24);
      expect(boites.commandes.bas).toBeLessThan(24);
      for (const t of boites.boutons) expect(t).toBeGreaterThanOrEqual(44);

      await capture(page, `${largeur}-1-vue-ensemble`);

      // Le contour : zoom ancré sur le point mesuré (au bord de la carte, les bornes peuvent le déplacer un
      // peu : sa position à l'écran est relue à chaque palier).
      const contour = await pointDuContour(page);
      expect(contour.score, "segment droit trouvé sur la côte des Landes").toBeLessThan(2.5);
      const epaisseurs: number[] = [await epaisseurContour(page, contour, or, fond)];
      const ancreContour = await versEcran(page, contour);
      for (let i = 0; i < 3; i++) {
        await cranCtrl(page, ancreContour, 1);
        await page.mouse.move(2, 2);
        epaisseurs.push(await epaisseurContour(page, contour, or, fond));
      }
      expect(await zoom(page)).toBe(8);
      for (const e of epaisseurs) {
        expect(
          e,
          `épaisseur du contour : ${epaisseurs.map((x) => x.toFixed(2)).join(" / ")} px`,
        ).toBeGreaterThan(1.5);
        expect(Math.abs(e - epaisseurs[0]!)).toBeLessThan(0.5);
      }
      await page.getByRole("button", { name: "Recentrer" }).click();
      await repos(page);

      // Mesures : un point de la trame, sur un nœud commun à tous les paliers (multiple de 14), loin des repères.
      const noeud = { x: 14 * 34, y: 14 * 33 };
      const fenetre = largeur >= 1000 ? 4 : 2;
      const surfaces: number[] = [await surfaceGrain(page, noeud, fond, fenetre)];
      const ancreNoeud = await versEcran(page, noeud);
      for (let i = 0; i < 3; i++) {
        await cranCtrl(page, ancreNoeud, 1);
        await page.mouse.move(2, 2);
        surfaces.push(await surfaceGrain(page, noeud, fond, fenetre));
      }
      for (const s of surfaces) {
        expect(
          s,
          `surface d'un point de la trame : ${surfaces.map((x) => x.toFixed(2)).join(" / ")} px²`,
        ).toBeGreaterThan(0.4);
        expect(s / surfaces[0]!).toBeGreaterThan(0.7);
        expect(s / surfaces[0]!).toBeLessThan(1.4);
      }
      await page.getByRole("button", { name: "Recentrer" }).click();
      await repos(page);
      expect(await etatDuCalque(page)).toEqual(avant);

      // Parcours sur Lyon : ×2, ×4, ×8, une capture à chaque palier ; les repères gardent leur taille.
      const tailleRepere = () =>
        page.evaluate(() => {
          const r = document
            .querySelector(
              '[data-point="demo-ines"] .dot.souris .mk, [data-point="demo-ines"] .dot .mk',
            )!
            .getBoundingClientRect();
          return { l: r.width, h: r.height };
        });
      const repere1 = await tailleRepere();
      const { ecran: ancreLyon, trace: sousLeCurseur } = await ancreSur(page, LYON);
      const noms: string[][] = [];
      for (const [i, palier] of [2, 4, 8].entries()) {
        await cranCtrl(page, ancreLyon, 1);
        expect(await zoom(page)).toBe(palier);
        await expect(page.locator("[data-niveau-zoom]")).toHaveText(`×${palier}`);
        // Ancrage : le point du tracé qui était sous le curseur y est toujours, au pixel près.
        const lyon = await versEcran(page, sousLeCurseur);
        expect(Math.hypot(lyon.x - ancreLyon.x, lyon.y - ancreLyon.y)).toBeLessThan(1);
        const repere = await tailleRepere();
        expect(Math.abs(repere.l - repere1.l)).toBeLessThan(0.75);
        expect(Math.abs(repere.h - repere1.h)).toBeLessThan(0.75);
        await sansDebordement(page);
        noms.push(await page.locator("[data-nom-ville]").allTextContents());
        await capture(page, `${largeur}-${i + 2}-x${palier}-lyon`);
      }
      // Lisibilité : Lyon est nommée à chaque palier ; le siège est nommé dès qu'il est dans la vue.
      for (const liste of noms) expect(liste).toContain("Lyon");
      expect(noms[0]).toContain("Siège · Grenoble");
      // Aucun nom n'en recouvre un autre.
      const boitesNoms = await page.locator("[data-nom-ville]").evaluateAll((els) =>
        els.map((e) => {
          const r = e.getBoundingClientRect();
          return [r.left, r.top, r.right, r.bottom];
        }),
      );
      for (let a = 0; a < boitesNoms.length; a++)
        for (let b = a + 1; b < boitesNoms.length; b++) {
          const [A, B] = [boitesNoms[a]!, boitesNoms[b]!];
          const recouvre = A[0]! < B[2]! && B[0]! < A[2]! && A[1]! < B[3]! && B[1]! < A[3]!;
          expect(recouvre, "deux noms de villes se recouvrent").toBe(false);
        }
      await expect(page.getByRole("button", { name: "Zoomer", exact: true })).toBeDisabled();

      // Retour : « Recentrer » rend exactement l'identité, et chaque point retrouve sa place du serveur.
      await page.getByRole("button", { name: "Recentrer" }).click();
      await repos(page);
      const apres = await etatDuCalque(page);
      expect(apres.transform).toBe("");
      expect(apres.calcule).toBe("none");
      expect(apres.points).toEqual(avant.points);
      expect(await zoom(page)).toBe(1);
      await expect(page.getByRole("button", { name: "Recentrer" })).toBeDisabled();
      await sansDebordement(page);
      await capture(page, `${largeur}-5-retour-vue-ensemble`);
    });

    test("la molette sans Ctrl fait défiler la page, et le dit ; le dézoom revient au centre sans glisser", async ({
      page,
    }) => {
      await ouvrir(page, largeur, hauteur);
      const centre = await versEcran(page, { x: 500, y: 430 });
      await page.mouse.move(centre.x, centre.y);
      const y0 = await page.evaluate(() => window.scrollY);
      await page.mouse.wheel(0, 240);
      await expect(page.locator(".cfu-voile")).toHaveAttribute("data-visible", "");
      await expect(page.locator(".cfu-voile")).toContainText("molette pour zoomer");
      await page.waitForTimeout(350);
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(y0 + 100);
      expect(await zoom(page)).toBe(1);
      // Le voile s'efface seul.
      await expect(page.locator(".cfu-voile")).not.toHaveAttribute("data-visible", "", {
        timeout: 4_000,
      });
      await page.evaluate((y) => window.scrollTo(0, y), y0);

      // Dézoom depuis un bord : la vue visée est bornée d'avance, l'animation y va tout droit. À chaque image,
      // la carte reste entre son point de départ et son point d'arrivée (aucun glissement parasite), et la vue
      // d'ensemble est exactement l'identité.
      const brest = await versEcran(page, { x: 110, y: 300 });
      await cranCtrl(page, brest, 1);
      await cranCtrl(page, brest, 1);
      expect(await zoom(page)).toBe(4);
      const trajet = await page.evaluate(async () => {
        const c = document.querySelector<HTMLElement>("[data-cadre-carte]")!;
        const lire = () => {
          const m = new DOMMatrixReadOnly(getComputedStyle(c).transform);
          return { z: m.a, tx: m.e, ty: m.f };
        };
        const vues = [lire()];
        document.querySelector<HTMLButtonElement>('.cfu-btn[aria-label="Recentrer"]')!.click();
        const t0 = performance.now();
        while (performance.now() - t0 < 600) {
          await new Promise((r) => requestAnimationFrame(r));
          vues.push(lire());
        }
        return vues;
      });
      const depart = trajet[0]!;
      for (let i = 1; i < trajet.length; i++) {
        const [a, b] = [trajet[i - 1]!, trajet[i]!];
        expect(b.z).toBeLessThanOrEqual(a.z + 0.001); // le zoom ne remonte jamais
        expect(Math.abs(b.tx)).toBeLessThanOrEqual(Math.abs(a.tx) + 0.5); // la carte revient, sans repartir
        expect(Math.abs(b.ty)).toBeLessThanOrEqual(Math.abs(a.ty) + 0.5);
        expect(Math.abs(b.tx)).toBeLessThanOrEqual(Math.abs(depart.tx) + 0.5);
      }
      await repos(page);
      expect((await etatDuCalque(page)).calcule).toBe("none");
    });

    test("double-clic : palier suivant sur le point visé ; clavier + − 0 et flèches", async ({
      page,
    }) => {
      await ouvrir(page, largeur, hauteur);
      // Massif central : aucun repère sous le curseur.
      const { ecran: vide, trace: sousLeDoigt } = await ancreSur(page, { x: 470, y: 560 });
      await page.mouse.dblclick(vide.x, vide.y);
      await repos(page);
      expect(await zoom(page)).toBe(2);
      const apres = await versEcran(page, sousLeDoigt);
      expect(Math.hypot(apres.x - vide.x, apres.y - vide.y)).toBeLessThan(1);

      await page.getByRole("button", { name: "Dézoomer" }).focus();
      await page.keyboard.press("+");
      await repos(page);
      expect(await zoom(page)).toBe(4);
      const avantFleche = await etatDuCalque(page);
      await page.keyboard.press("ArrowRight");
      await repos(page);
      expect((await etatDuCalque(page)).transform).not.toBe(avantFleche.transform);
      await page.keyboard.press("-");
      await repos(page);
      expect(await zoom(page)).toBe(2);
      await page.keyboard.press("0");
      await repos(page);
      expect(await zoom(page)).toBe(1);
      expect((await etatDuCalque(page)).calcule).toBe("none");
    });
  });
}

test.describe("tactile (390 px)", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("deux doigts pincent et déplacent ; un doigt fait défiler la page, et le dit sur la carte zoomée", async ({
    page,
  }) => {
    await ouvrir(page, 390, 844);
    const cdp = await page.context().newCDPSession(page);
    const c = await versEcran(page, LYON);
    const doigts = (ecart: number, dy = 0) => [
      { x: c.x - ecart, y: c.y + dy, id: 0 },
      { x: c.x + ecart, y: c.y + dy, id: 1 },
    ];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: doigts(30) });
    for (let e = 34; e <= 90; e += 4) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: doigts(e) });
      await page.waitForTimeout(16);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await repos(page);
    const z = await zoom(page);
    expect(z).toBeGreaterThan(2.5);
    expect(z).toBeLessThanOrEqual(8);
    // Lyon est resté sous les doigts (au jeu des bornes près).
    const lyon = await versEcran(page, LYON);
    expect(Math.hypot(lyon.x - c.x, lyon.y - c.y)).toBeLessThan(24);
    await capture(page, "390-6-pincement");

    // Un doigt sur la carte zoomée : la page défile, la carte ne bouge pas, un voile explique le geste.
    const avant = await etatDuCalque(page);
    const y0 = await page.evaluate(() => window.scrollY);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: c.x, y: c.y, id: 0 }],
    });
    for (let d = 10; d <= 160; d += 15) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: c.x, y: c.y - d, id: 0 }],
      });
      await page.waitForTimeout(16);
    }
    await expect(page.locator(".cfu-voile")).toContainText("Deux doigts pour déplacer la carte");
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(y0 + 60);
    expect((await etatDuCalque(page)).transform).toBe(avant.transform);

    // Pincement vers l'intérieur jusqu'en dessous de ×1 : retour exact à la vue d'ensemble.
    await page.evaluate((y) => window.scrollTo(0, y), y0);
    await page.waitForTimeout(200);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: doigts(120) });
    for (let e = 110; e >= 10; e -= 10) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: doigts(e) });
      await page.waitForTimeout(16);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await repos(page);
    expect(await zoom(page)).toBe(1);
    expect((await etatDuCalque(page)).calcule).toBe("none");
  });
});
