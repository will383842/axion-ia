// Recette V10 — parcours 30 : Accueil du PREMIER JOUR (E-02, personnage « Hugo », dossier sans entreprise).
// À jouer AVANT le 31 : le dossier d'essai est unique et reçoit ensuite une entreprise.
// 390 et 1280 px, dossier d'essai pilote seulement, lecture seule. Contrôles automatiques à chaque page :
// débordement, textes interdits, taille de texte ≥ 18 px.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import type { ApporteurMonde } from "./outillage/campagne";
import { LARGEURS, dossierEssai, visiterEspace } from "./outillage/recette-v10";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.skip(
  process.env["E2E_RECETTE_V10"] !== "1",
  "recette V10 : serveur avec APPORTEUR_ESPACE_V10_PILOTES=<dossier d'essai> et E2E_RECETTE_V10=1",
);

let ap: ApporteurMonde;
test.beforeAll(() => {
  ap = dossierEssai();
});

for (const largeur of LARGEURS) {
  test.describe(`@apporteur parcours 30 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 844 } });

    test(`30.${largeur}.a l'accueil du premier jour : titre, déclarer, aucun challenge`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap);
      await expect(
        page.getByRole("link", { name: /Déclarer une entreprise/ }).first(),
      ).toBeVisible();
      // Aucun décompte, aucun « 0 sur 9 » (EXEC-DESIGN § 0 bis.7 ; E-18), aucune trace de challenge.
      await expect(page.getByText(/0 sur 9/)).toHaveCount(0);
      await expect(page.getByText(/Prime du mois|Présenter un contact/)).toHaveCount(0);
    });

    test(`30.${largeur}.b « Pour démarrer » est en tête, avec ses trois étapes`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap);
      const bloc = page.locator("section", {
        has: page.getByRole("heading", { name: /Pour démarrer/ }),
      });
      await expect(bloc).toBeVisible();
      await expect(bloc.getByRole("link")).toHaveCount(3);
    });

    test(`30.${largeur}.c le menu : « Ma page web » juste après Accueil`, async ({ page }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap);
      if (largeur >= 900) {
        const entrees = await page
          .getByRole("navigation", { name: "Navigation de l'espace" })
          .getByRole("link")
          .allInnerTexts();
        const propres = entrees.map((t) => t.replace(/\s+/g, " ").trim());
        expect(propres[0]).toMatch(/^Accueil/);
        expect(propres[1]).toMatch(/^Ma page web/);
      }
    });
  });
}
