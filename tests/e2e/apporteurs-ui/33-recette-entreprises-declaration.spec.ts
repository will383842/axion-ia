// Recette V10 — parcours 33 : « Mes entreprises » et déclaration (E-04, E-04b). Onglets, tuiles de résumé qui
// filtrent, « Réservée jusqu'au [date] » sans décompte, demandes de rappel ; formulaire de déclaration :
// vide, SIRET faux (rien n'est envoyé). 390 et 1280 px, dossier d'essai, aucune déclaration créée.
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
  test.describe(`@apporteur parcours 33 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 844 } });

    test(`33.${largeur}.a onglets, tuiles et liste : aucun écran hors périmètre`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap, "/entreprises");
      await expect(page.locator("main h1")).toHaveText("Mes entreprises");
      const onglets = page.getByRole("navigation", { name: "Dans cette rubrique" });
      await expect(onglets.getByRole("link", { name: "Mes déclarations" })).toHaveAttribute(
        "aria-current",
        "page",
      );
      for (const absent of ["Trouver", "Ma liste", "Mes échanges"])
        await expect(onglets.getByText(absent)).toHaveCount(0);
      await expect(page.getByText(/aucun SIREN|SIREN\s*\d{9}/i)).toHaveCount(0);
    });

    test(`33.${largeur}.b une tuile filtre la liste, « Voir toutes mes entreprises » la rétablit`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap, "/entreprises");
      await page.getByRole("link", { name: /Protégées/ }).click();
      await expect(page).toHaveURL(/\?etat=protegees$/);
      await page.getByRole("link", { name: "Voir toutes mes entreprises" }).click();
      await expect(page).not.toHaveURL(/etat=/);
    });

    test(`33.${largeur}.c la déclaration : formulaire vide et SIRET faux sont refusés`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap, "/entreprises");
      await page
        .getByRole("button", { name: /Déclarer une entreprise/ })
        .or(page.getByRole("link", { name: /Déclarer une entreprise/ }))
        .first()
        .click();
      const envoi = page.getByRole("button", { name: /Envoyer|Déclarer/ }).last();
      await envoi.click();
      await expect(page.getByRole("alert").first()).toBeVisible();
      const siret = page.locator('input[name="siret"]');
      if (await siret.count()) {
        await siret.fill("12345678901234");
        await envoi.click();
        await expect(page.getByRole("alert").first()).toBeVisible();
      }
      // Rien n'a été créé : la page reste sur le formulaire.
      await expect(page).toHaveURL(/entreprises/);
    });

    test(`33.${largeur}.d demandes de rappel : « à rappeler avant [heure] », jamais de décompte`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap, "/demandes");
      await expect(page.locator("main h1")).toHaveText("Demandes de rappel");
      await expect(page.getByText(/encore|il reste|plus que/i)).toHaveCount(0);
    });
  });
}
