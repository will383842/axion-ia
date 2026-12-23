import { test, expect, type Page } from "@playwright/test";

import { exigerForme, feuilleAppliquee, pageAllumee } from "./outils";

/**
 * Allumage du lot 8 : ce que reçoit le PUBLIC (aucun cookie d'aperçu) sur chaque page allumée. Réponse 200, un seul
 * `<h1>`, un seul `<main>`, feuille de la page appliquée, un seul « Accueil » dans le fil d'Ariane, aucune erreur en
 * console, rien qui déborde à 390 px. La brève, la fiche et le communiqué viennent de la base : première adresse liée
 * depuis leur liste ; sans contenu publié, le cas est ignoré.
 */
test.describe.configure({ timeout: 90_000 });

interface Cas {
  nom: string;
  cle: string;
  liste: string;
  feuille: string;
  /** Page de détail : première adresse sous `liste` qui passe ce filtre. */
  detail?: RegExp;
}

const CAS: readonly Cas[] = [
  {
    nom: "base de connaissances",
    cle: "connaissances",
    liste: "/fr/connaissances",
    feuille: "actualites-connaissances.css",
  },
  {
    nom: "fiche de connaissance",
    cle: "connaissances",
    liste: "/fr/connaissances",
    feuille: "actualites-connaissances.css",
    detail: /^\/fr\/connaissances\/(?!page\/)[^/#?]+$/,
  },
  {
    nom: "implantations",
    cle: "implantations",
    liste: "/fr/implantations",
    feuille: "implantations.css",
  },
  {
    nom: "brève",
    cle: "actualite",
    liste: "/fr/actualites",
    feuille: "actualites-connaissances.css",
    detail: /^\/fr\/actualites\/(?!feed\.xml)[^/#?]+$/,
  },
  {
    nom: "communiqué",
    cle: "presse-communique",
    liste: "/fr/presse",
    feuille: "presse-communique.css",
    detail: /^\/fr\/presse\/(?!kit-media)[^/#?]+$/,
  },
];

async function adresseDe(page: Page, cas: Cas): Promise<string | null> {
  if (!cas.detail) return cas.liste;
  const r = await page.goto(cas.liste);
  expect(r?.status(), cas.liste).toBe(200);
  const hrefs = await page
    .locator("main a[href]")
    .evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
  return hrefs.find((h) => cas.detail!.test(h)) ?? null;
}

for (const cas of CAS) {
  test(`${cas.nom} : page 2027 servie au public à 390 px`, async ({ page }) => {
    expect(pageAllumee(cas.cle), cas.cle).toBe(true);
    await page.setViewportSize({ width: 390, height: 844 });
    const adresse = await adresseDe(page, cas);
    test.skip(!adresse, "aucun contenu publié en base");

    const erreurs: string[] = [];
    page.on("pageerror", (e) => erreurs.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text()))
        erreurs.push(m.text());
    });
    const r = await page.goto(adresse!);
    expect(r?.status()).toBe(200);
    await expect(page.locator(`[data-refonte="2027"][data-page="${cas.cle}"]`)).toHaveCount(1);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("main")).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      new RegExp(`${adresse}$`),
    );
    await expect(
      page.locator("main").getByRole("link", { name: "Accueil", exact: false }),
    ).toHaveCount(1);
    expect(await feuilleAppliquee(page, cas.feuille)).toBe(true);
    // Avant `exigerForme` : il passe les images en « eager », ce qu'une hydratation encore en cours signalerait comme erreur.
    await page.waitForLoadState("load");
    expect(erreurs).toEqual([]);
    await exigerForme(page);
  });
}
