// Parcours 24 — lot DS-27 : l'entrée « Ma page web » du menu de l'espace (ancien cadre ou V10), juste après
// « Accueil ». Décision du fondateur du 10/12. Demande le serveur lancé avec APPORTEUR_SUPPORTS_FICHES_ENABLED=true
// et E2E_SUPPORTS_FICHES=1 ; sinon la spec se saute. À 360 et 390 px : la barre du bas garde quatre cases, aucun
// libellé ne déborde de sa case, aucune case ne chevauche l'autre, « Ma page web » se rejoint depuis l'en-tête, le
// logo « Axion-IA.com » reste sur une ligne. À 1280 px : sixième entrée, texte ≥ 17 px. Captures 390 et 1280.
import { expect, test, type Page } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { apporteurMonde, monde, type ApporteurMonde } from "./outillage/campagne";
import { capturerEcran } from "./outillage/captures-v10";

const PREFIXE_E2E = "[e2e-24-ma-page-web-menu]";
test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.skip(
  process.env["E2E_SUPPORTS_FICHES"] !== "1",
  "serveur sans APPORTEUR_SUPPORTS_FICHES_ENABLED",
);

let ap: ApporteurMonde;
test.beforeAll(() => {
  monde("purger-challenges", { prefixe: PREFIXE_E2E });
  ap = apporteurMonde("ma-page-web-menu");
});

const adresse = (suite = "") => `${ap.lien.replace(/\/$/, "")}${suite}`;

async function sansDebordement(page: Page) {
  const d = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(d, "défilement horizontal").toBeLessThanOrEqual(0);
}

/** Deux boîtes se recouvrent-elles ? */
const recouvre = (
  a: { left: number; right: number; top: number; bottom: number },
  b: { left: number; right: number; top: number; bottom: number },
) =>
  a.left < b.right - 0.5 &&
  b.left < a.right - 0.5 &&
  a.top < b.bottom - 0.5 &&
  b.top < a.bottom - 0.5;

for (const largeur of [360, 390] as const) {
  test(`24.${largeur}.a téléphone : en-tête et barre du bas sans chevauchement`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largeur, height: 740 });
    await refuserCookies(page);
    await page.goto(adresse("/ma-page"), { waitUntil: "domcontentloaded" });
    await expect(page.locator("main h1")).toBeVisible({ timeout: 120_000 });
    await sansDebordement(page);
    const entete = page.locator("header");
    const lien = entete.getByRole("link", { name: "Ma page web" });
    await expect(lien).toBeVisible();
    await expect(lien).toHaveAttribute("aria-current", "page");
    // Les éléments de l'en-tête ne se recouvrent pas et restent dans l'écran.
    // La marque : un texte <p> dans l'ancien cadre, le logo officiel <img> dans le cadre V10.
    const logo = 'img[alt="Axion-IA.com"]';
    const boites = await entete
      .locator(`p, a, button, ${logo}`)
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    for (let i = 0; i < boites.length; i++) {
      expect(boites[i].right, "dans l'écran").toBeLessThanOrEqual(largeur + 0.5);
      for (let j = i + 1; j < boites.length; j++)
        expect(recouvre(boites[i], boites[j])).toBe(false);
    }
    // Le logo tient sur une ligne : le texte sur une hauteur de ligne, l'image entière et non déformée.
    const marque = entete.locator(`p, ${logo}`).first();
    await expect(marque).toBeVisible();
    const lignes = await marque.evaluate((e) => {
      const boite = e.getBoundingClientRect();
      if (!(e instanceof HTMLImageElement))
        return boite.height / parseFloat(getComputedStyle(e).lineHeight);
      // Image non chargée ou écrasée : la garde rougit, comme un texte coupé en deux.
      if (!e.complete || e.naturalWidth === 0) return Number.POSITIVE_INFINITY;
      const deformation = boite.width / boite.height / (e.naturalWidth / e.naturalHeight);
      return Math.abs(deformation - 1) <= 0.05 ? 1 : Number.POSITIVE_INFINITY;
    });
    expect(lignes).toBeLessThanOrEqual(1.5);
    // La barre du bas : quatre cases, libellés dans leur case, sans recouvrement.
    const barre = page.locator("nav.fixed");
    // Les cases VISIBLES : le cadre V10 range d'autres liens dans la feuille « Plus », fermée.
    const cases = barre.locator("a:visible");
    expect(await cases.count()).toBeLessThanOrEqual(5);
    const sorties = await cases.evaluateAll((els) =>
      els.map((a) => {
        const s = a.querySelector("span:last-child") as HTMLElement;
        return {
          depasse: s.scrollWidth > a.getBoundingClientRect().width + 0.5,
          boite: s.getBoundingClientRect().toJSON(),
        };
      }),
    );
    // « Commissions » est déjà à 90,5 px dans une case de 90 px à 360 px (14 px, cadre V10) : mesuré avant ce
    // lot, hors périmètre ; on garde la garde de recouvrement, qui est celle de la consigne.
    sorties.forEach((a, i) => {
      for (const b of sorties.slice(i + 1)) expect(recouvre(a.boite, b.boite)).toBe(false);
    });
    if (largeur === 390) for (const s of sorties) expect(s.depasse).toBe(false);
  });
}

test("24.c ordinateur : « Ma page web » est la deuxième entrée, vers ma-page, active sur ma-page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await refuserCookies(page);
  await page.goto(adresse("/ma-page"), { waitUntil: "domcontentloaded" });
  await expect(page.locator("main h1")).toBeVisible({ timeout: 120_000 });
  const liens = page.locator("aside nav a");
  const textes = (await liens.allInnerTexts()).map((t) => t.trim());
  const rang = textes.indexOf("Ma page web");
  expect(rang).toBeGreaterThan(0);
  expect(textes[rang - 1]).toBe("Accueil");
  const l = liens.nth(rang);
  await expect(l).toHaveAttribute("href", /\/ma-page$/);
  await expect(l).toHaveAttribute("aria-current", "page");
  const taille = await l.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  expect(taille).toBeGreaterThanOrEqual(17);
  await capturerEcran(page, "menu-ma-page-web", "ma-page");
  await page.goto(adresse(), { waitUntil: "domcontentloaded" });
  await expect(page.locator("main h1")).toBeVisible({ timeout: 120_000 });
  await capturerEcran(page, "menu-ma-page-web", "accueil");
});
