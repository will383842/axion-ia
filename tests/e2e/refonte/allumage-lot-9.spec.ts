import { test, expect } from "@playwright/test";

import { axeSansErreur, exigerForme, feuilleAppliquee, pageAllumee, pageStable } from "./outils";

/**
 * Allumage du lot 9 : ce que reçoit le PUBLIC (aucun cookie d'aperçu) sur les pages de livres. Réponse 200, un seul
 * `<h1>`, un seul `<main>`, feuille de la page appliquée, un seul « Accueil » dans le fil d'Ariane, données structurées,
 * aucune erreur en console, rien qui déborde à 390 et 1440 px. Le catalogue est un module statique : aucun cas ignoré.
 * Les pages secteur × activité restent éteintes : on vérifie qu'elles mènent au secteur, jamais à une 404.
 */
test.describe.configure({ timeout: 90_000 });

const CAS = [
  { nom: "hub des livres", cle: "livres", adresse: "/fr/livres", type: "CollectionPage" },
  { nom: "fiche livre", cle: "livre-fiche", adresse: "/fr/livres/le-second", type: "Book" },
] as const;

for (const cas of CAS) {
  for (const width of [390, 1440]) {
    test(`${cas.nom} : page 2027 servie au public à ${width} px`, async ({ page }) => {
      expect(pageAllumee(cas.cle), cas.cle).toBe(true);
      await page.setViewportSize({ width, height: 900 });
      const erreurs: string[] = [];
      page.on("pageerror", (e) => erreurs.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text()))
          erreurs.push(m.text());
      });
      const r = await page.goto(cas.adresse);
      expect(r?.status()).toBe(200);
      await expect(page.locator(`[data-refonte="2027"][data-page="${cas.cle}"]`)).toHaveCount(1);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("main")).toHaveCount(1);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        new RegExp(`${cas.adresse}$`),
      );
      await expect(
        page.locator("main").getByRole("link", { name: "Accueil", exact: false }),
      ).toHaveCount(1);
      const jsonLd = (
        await page.locator('script[type="application/ld+json"]').allTextContents()
      ).join("\n");
      expect(jsonLd).toContain(`"@type":"${cas.type}"`);
      expect(jsonLd).toContain('"@type":"BreadcrumbList"');
      expect(await feuilleAppliquee(page, `/${cas.cle}.css`)).toBe(true);
      await page.waitForLoadState("load");
      expect(erreurs).toEqual([]);
      await pageStable(page, `/${cas.cle}.css`);
      await exigerForme(page);
      await axeSansErreur(page);
    });
  }
}

test("le hub mène à la fiche, et la fiche revient au hub", async ({ page }) => {
  for (const [depuis, vers] of [
    ["/fr/livres", "/fr/livres/le-second"],
    ["/fr/livres/le-second", "/fr/livres"],
  ] as const) {
    await page.goto(depuis);
    await expect(page.locator(`main a[href="${vers}"]`).first()).toBeVisible();
  }
});

test("secteur × activité (clé éteinte) : 301 vers le secteur, jamais de 404", async ({
  request,
}) => {
  const adresse = "/fr/secteurs/juridique/audit";
  const r = await request.get(adresse, { maxRedirects: 0 });
  expect(r.status()).toBe(301);
  expect(r.headers()["location"]).toMatch(/\/fr\/secteurs\/juridique$/);
  expect((await request.get(adresse)).status()).toBe(200);
});
