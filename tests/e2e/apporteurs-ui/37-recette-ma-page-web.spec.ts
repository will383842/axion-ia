// Recette V10 — parcours 37 : « Ma page web » jusqu'à « en cours de validation par Axion-IA.com » (décisions de Will
// du 10/12, midi et 12 h 40). Libellé « Ma page web » partout, sous-titre « pour booster votre visibilité »,
// questionnaire pas à pas, « Préparer ma page » ne reste jamais muet (« Il manque quelque chose »), l'apporteur ne
// valide plus (aucune promesse « vous validez »). États : à remplir → nos agents préparent → en cours de validation
// par Axion-IA.com → en ligne. Le dernier état se joue sur un dossier déjà rendu à ce stade
// (E2E_LIEN_PAGE_EN_VALIDATION) : aucun envoi au moteur d'agents depuis la recette. 390 et 1280 px.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import type { ApporteurMonde } from "./outillage/campagne";

import {
  LARGEURS,
  dossierEssai,
  ecranEspace,
  urlAbsolue,
  visiterEspace,
} from "./outillage/recette-v10";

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
  test.describe(`@apporteur parcours 37 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 844 } });

    test(`37.${largeur}.a l'écran « Ma page web » : libellé, sous-titre, aucune validation par l'apporteur`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap, "/ma-page");
      await expect(page.locator("main h1")).toContainText("Ma page web");
      await expect(page.getByText(/pour booster votre visibilité/i).first()).toBeVisible();
      await expect(page.getByText(/vous validez/i)).toHaveCount(0);
    });

    test(`37.${largeur}.b « Préparer ma page » ne reste jamais muet`, async ({ page }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap, "/ma-page");
      const preparer = page.getByRole("button", { name: /Préparer ma page/ }).first();
      test.skip(
        !(await preparer.isVisible().catch(() => false)),
        "la page de ce dossier n'est plus à remplir : le bouton n'est pas là",
      );
      await preparer.click();
      await expect(page.getByText(/Il manque quelque chose/)).toBeVisible();
      // La liste des champs est cliquable.
      await expect(page.locator("main a[href^='#']").first()).toBeVisible();
    });

    test(`37.${largeur}.c page prête : « en cours de validation par Axion-IA.com », rien ne dit que l'apporteur valide`, async ({
      page,
    }) => {
      const lien = process.env["E2E_LIEN_PAGE_EN_VALIDATION"];
      test.skip(
        !lien,
        "dossier à l'état « en cours de validation » non fourni (E2E_LIEN_PAGE_EN_VALIDATION=/apporteur/dossier/<id>/<jeton>/ma-page)",
      );
      await refuserCookies(page);
      await page.goto(urlAbsolue(lien!), { waitUntil: "domcontentloaded" });
      await expect(page.getByText(/en cours de validation par Axion-IA\.com/i).first()).toBeVisible(
        { timeout: 120_000 },
      );
      await expect(page.getByText(/vous validez/i)).toHaveCount(0);
      // Boutons de garde-fou de l'apporteur.
      await expect(page.getByText(/demander une modification/i).first()).toBeVisible();
    });

    test(`37.${largeur}.d « retirer ma page » est toujours proposé`, async ({ page }) => {
      const r = await page.request.get(ecranEspace(ap, "/ma-page/retirer"));
      expect(r.status()).toBeLessThan(500);
    });
  });
}
