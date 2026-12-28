import { test, expect } from "@playwright/test";

import { axeSansErreur, exigerForme, feuilleAppliquee, pageAllumee, pageStable } from "./outils";

/**
 * Allumage du lot 13 : le portail stagiaire et ses pages à jeton, tels que le PUBLIC les reçoit (aucun cookie d'aperçu,
 * aucune session, jeton faux). Un seul `<h1>`, un seul en-tête visible (celui du portail), pas de pied public, jamais
 * indexé, feuilles appliquées, rien qui déborde à 390 et 1440 px. Les écrans qui demandent un vrai jeton sont joués par
 * `pages-a-jeton/jeton-stagiaire-*.spec.ts` et `qualiopi/parcours/06-stagiaire-mobile.spec.ts`.
 */
test.describe.configure({ timeout: 90_000 });

/**
 * Textes de cadre à 14-15 px au téléphone (étiquette d'en-tête, pied, libellé de champ, note), posés par
 * `espaces-connectes.css`, partagée avec d'autres espaces : hors du seul contrôle de taille. Le contenu reste mesuré.
 */
const CADRE_PARTAGE = ".hd-lbl, footer.ft, .micro, .reprise label";

const FAUX = "jeton-faux-lot-13";
const PAGES = [
  { chemin: "demander-acces", statut: 200, h1: "Accéder à mon espace" },
  { chemin: "acces-invalide", statut: 200, h1: "Ce lien ne fonctionne plus" },
  {
    chemin: `emarger/${FAUX}`,
    statut: 200,
    h1: "Ce lien ne permet pas d’accéder à la feuille",
  },
  { chemin: `presence/${FAUX}`, statut: 200, h1: "Lien invalide ou expiré" },
  { chemin: `signer/${FAUX}`, statut: 200, h1: "Lien invalide" },
  { chemin: `enquete/${FAUX}`, statut: 404, h1: "Ce lien n’est plus valide" },
] as const;

for (const largeur of [390, 1440]) {
  for (const { chemin, statut, h1 } of PAGES) {
    test(`portail/${chemin} : page 2027 servie au public en ${statut} à ${largeur} px`, async ({
      page,
    }) => {
      expect(pageAllumee("portail")).toBe(true);
      await page.setViewportSize({ width: largeur, height: 900 });
      const erreurs: string[] = [];
      page.on("pageerror", (e) => erreurs.push(e.message));
      const r = await page.goto(`/fr/portail/${chemin}`);
      expect(r?.status()).toBe(statut);
      expect(new URL(page.url()).pathname).toBe(`/fr/portail/${chemin}`);
      await expect(page.locator('[data-refonte="2027"][data-page="portail"]')).toHaveCount(1);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1")).toHaveText(h1);
      // `.first()` : sur une 404, Next ajoute son propre `noindex`. Aucune balise ne doit autoriser l'indexation.
      await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
        "content",
        /noindex/,
      );
      await expect(page.locator('meta[name="robots"]:not([content*="noindex"])')).toHaveCount(0);

      for (const feuille of ["espaces-connectes.css", "portail.css", "pages-usage.css"])
        expect(await feuilleAppliquee(page, feuille), feuille).toBe(true);
      await pageStable(page, "portail.css");

      // Un seul en-tête visible : celui du portail. L'en-tête et le pied publics ne s'affichent pas.
      await expect(page.locator(".esp header.hd")).toBeVisible();
      await expect(page.locator('[data-chrome="entete-public"]:visible')).toHaveCount(0);
      await expect(page.locator('[data-chrome="pied-public"]:visible')).toHaveCount(0);
      await expect(page.locator(".esp footer.ft")).toBeVisible();

      expect(erreurs).toEqual([]);
      await exigerForme(page, { exclureTaille: CADRE_PARTAGE });
      await axeSansErreur(page);
    });
  }
}
