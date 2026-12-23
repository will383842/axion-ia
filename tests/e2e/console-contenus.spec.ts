/**
 * Console contenus (F156, lot L9) — parcours e2e en LECTURE SEULE.
 *
 * Vérifie :
 *  1. les 6 pages de la console répondent 200 ;
 *  2. le menu de gauche mène à chacune des 6 entrées ;
 *  3. un clic sur un titre du calendrier ouvre la bonne fiche (saut propre si le calendrier est vide) ;
 *  4. aucun texte interdit n'apparaît dans les pages.
 *
 * ⛔ Ce test n'écrit jamais : aucun clic sur Approuver, Publier, Rattraper ni sur un bouton
 * de formulaire. Il ne fait que naviguer et lire.
 *
 * Connexion : la fixture admin partagée (`loginAsAdmin`) et le préfixe de test `ADMIN_PREFIX`.
 */

import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { ADMIN_PREFIX, baseSemeeAttendue, loginAsAdmin } from "./fixtures/admin-auth";

const RACINE = `/fr/${ADMIN_PREFIX}/contenus`;

const PAGES = [
  { entree: "Accueil", chemin: RACINE },
  { entree: "À relire", chemin: `${RACINE}/relire` },
  { entree: "Campagnes", chemin: `${RACINE}/campagnes` },
  { entree: "Calendrier", chemin: `${RACINE}/calendrier` },
  { entree: "Publiés", chemin: `${RACINE}/publies` },
  { entree: "Réglages", chemin: `${RACINE}/reglages` },
] as const;

const TEXTES_INTERDITS = ["aucun gain garanti", "paiement en ligne"];

test.describe("console contenus — parcours en lecture seule", () => {
  test.describe.configure({ timeout: 300_000 });

  let contexte: BrowserContext | undefined;
  let page: Page;

  test.beforeAll(async ({ browser }, testInfo) => {
    // Le crochet garde 30 s par défaut ; la connexion peut en demander davantage.
    test.setTimeout(300_000);
    contexte = await browser.newContext(
      testInfo.project.use.baseURL ? { baseURL: testInfo.project.use.baseURL } : {},
    );
    page = await contexte.newPage();
    try {
      await loginAsAdmin(page);
    } catch (e) {
      // En CI la base est semée : l'échec est un défaut. En local sur base vide : dispense.
      if (baseSemeeAttendue()) throw e;
      test.skip(true, "Connexion admin impossible (base non semée en local).");
    }
  });

  test.afterAll(async () => {
    await contexte?.close();
  });

  for (const { entree, chemin } of PAGES) {
    test(`la page « ${entree} » répond 200 et ne contient aucun texte interdit`, async () => {
      const reponse = await page.goto(chemin);
      expect(reponse?.status()).toBe(200);
      await expect(page.locator(".cc-app")).toBeVisible();
      const texte = ((await page.locator("body").innerText()) ?? "").toLowerCase();
      for (const interdit of TEXTES_INTERDITS) {
        expect(texte, `texte interdit « ${interdit} » sur ${chemin}`).not.toContain(interdit);
      }
    });
  }

  test("le menu de gauche mène aux 6 entrées", async () => {
    await page.goto(RACINE);
    const menu = page.getByRole("navigation", { name: "Menu de la console contenus" });
    for (const { entree, chemin } of PAGES) {
      await page.goto(RACINE);
      const lien = menu.locator(`a[href="${chemin}"]`);
      await expect(lien, `entrée « ${entree} » absente du menu`).toHaveCount(1);
      await lien.click();
      await page.waitForURL((u) => u.pathname === chemin);
      await expect(menu.locator(`a[href="${chemin}"]`)).toHaveAttribute("aria-current", "page");
    }
  });

  test("un clic sur un titre du calendrier ouvre la bonne fiche", async () => {
    await page.goto(`${RACINE}/calendrier`);
    const titres = page.locator(`a[href*="${RACINE}/article/"]`);
    if ((await titres.count()) === 0) {
      test.skip(true, "Calendrier vide : aucune fiche à ouvrir (aucune donnée semée).");
    }
    const premier = titres.first();
    const href = await premier.getAttribute("href");
    expect(href).toBeTruthy();
    await premier.click();
    await page.waitForURL(
      (u) => decodeURIComponent(u.pathname) === decodeURIComponent(href!.split("?")[0]!),
    );
    await expect(page.locator(".cc-app")).toBeVisible();
    const texte = (await page.locator("body").innerText()).toLowerCase();
    for (const interdit of TEXTES_INTERDITS) {
      expect(texte).not.toContain(interdit);
    }
  });
});
