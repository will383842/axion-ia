import { test, expect } from "@playwright/test";

import {
  axeSansErreur,
  exigerForme,
  feuilleAppliquee,
  jsonLdUnique,
  pageAllumee,
  robotsAttendu,
} from "./outils";

/**
 * Allumage du lot 10 : ce que reçoit le PUBLIC (aucun cookie d'aperçu, aucune session). Rubriques du blog et portes de
 * l'espace formateur. Réponse 200, un seul `<h1>`, un seul `<main>`, feuille appliquée, aucune erreur en console, rien
 * qui déborde à 390 et 1440 px. Les pages connectées de l'espace renvoient toujours vers la connexion. Les facettes du
 * blog (secteur, taille, service, thème, auteur) sont redirigées vers le blog par `next.config.ts` : on le vérifie.
 */
test.describe.configure({ timeout: 90_000 });

const ESPACE = "/fr/espace-formateur";
const CAS = [
  {
    nom: "rubriques du blog",
    cle: "blog-rubrique",
    adresse: "/fr/blog/categorie",
    feuille: "blog.css",
    blog: true,
  },
  {
    nom: "une rubrique",
    cle: "blog-rubrique",
    adresse: "/fr/blog/categorie/blog-implementations-ia",
    feuille: "blog-rubrique.css",
    blog: true,
  },
  {
    nom: "porte de l'espace formateur",
    cle: "porte-formateur",
    adresse: `${ESPACE}/connexion`,
    feuille: "formateur-porte.css",
    blog: false,
  },
  {
    nom: "proposition de mission, lien périmé",
    cle: "espace-formateur",
    adresse: `${ESPACE}/mission/jeton-perime`,
    feuille: "formateur-mission.css",
    blog: false,
  },
] as const;

for (const cas of CAS) {
  for (const largeur of [390, 1440]) {
    test(`${cas.nom} : page 2027 servie au public à ${largeur} px`, async ({ page }) => {
      expect(pageAllumee(cas.cle), cas.cle).toBe(true);
      await page.setViewportSize({ width: largeur, height: 900 });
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
      expect((await page.title()).match(/Axion-IA/g)).toHaveLength(1);
      const robots = page.locator('meta[name="robots"]');
      if (cas.blog) {
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
          "href",
          new RegExp(`${cas.adresse}$`),
        );
        await expect(robots).toHaveAttribute(
          "content",
          robotsAttendu(cas.cle, { dependDesDonnees: true }),
        );
        await expect(
          page.locator("main").getByRole("link", { name: "Accueil", exact: false }),
        ).toHaveCount(1);
        await jsonLdUnique(page);
      } else {
        // Pages privées : jamais indexées, même allumées.
        await expect(robots).toHaveAttribute("content", /noindex/);
      }
      expect(await feuilleAppliquee(page, cas.feuille)).toBe(true);
      // Avant `exigerForme` : il passe les images en « eager », ce qu'une hydratation en cours signalerait.
      await page.waitForLoadState("load");
      expect(erreurs).toEqual([]);
      await exigerForme(page);
      await axeSansErreur(page);
    });
  }
}

test("espace formateur : sans session, chaque page connectée renvoie vers la connexion", async ({
  page,
}) => {
  const id = "00000000-0000-4000-8000-000000000000";
  for (const p of [
    "",
    "/sessions",
    `/sessions/${id}`,
    "/seances",
    `/seances/${id}`,
    "/remuneration",
    "/dossier",
  ]) {
    await page.goto(`${ESPACE}${p}`);
    expect(new URL(page.url()).pathname, p).toBe(`${ESPACE}/connexion`);
  }
});

test("facettes du blog : redirigées vers le blog, jamais de 404", async ({ request }) => {
  for (const p of [
    "secteur/industrie",
    "taille/pme",
    "service/audit",
    "tag/ia",
    "auteur/williams",
  ]) {
    const r = await request.get(`/fr/blog/${p}`);
    expect(r.status(), p).toBe(200);
    expect(new URL(r.url()).pathname, p).toBe("/fr/blog");
  }
});
