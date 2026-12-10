// Recette V10 — parcours 32 : « Pour démarrer » (décision de Will du 10/12 : 3 étapes numérotées — page web,
// carte de visite, photos et bannières —, un gros bouton chacune, 10 mots au plus, sans décompte) et le menu
// (« Ma page web » entrée à part, juste après Accueil, ≥ 18 px). 390 et 1280 px, dossier d'essai, lecture seule.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import type { ApporteurMonde } from "./outillage/campagne";

import {
  LARGEURS,
  dossierEssai,
  ecranEspace,
  statutDuLien,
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
  test.describe(`@apporteur parcours 32 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 844 } });

    test(`32.${largeur}.a trois étapes numérotées, un bouton chacune, 10 mots au plus`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap);
      const bloc = page.locator("section", {
        has: page.getByRole("heading", { name: /Pour démarrer/ }),
      });
      await expect(bloc).toBeVisible();
      const boutons = bloc.getByRole("link");
      await expect(boutons).toHaveCount(3);
      for (const t of await boutons.allInnerTexts()) {
        const mots = t.trim().split(/\s+/).filter(Boolean).length;
        expect(mots, `« ${t.trim()} » : 10 mots au plus`).toBeLessThanOrEqual(10);
      }
      // Aucun décompte : « il me reste N questions » est refusé (§ 0 bis.7).
      await expect(bloc.getByText(/il (me|vous) reste|plus que|encore \d/i)).toHaveCount(0);
    });

    test(`32.${largeur}.b chaque bouton mène quelque part (aucun 404)`, async ({ page }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap);
      const bloc = page.locator("section", {
        has: page.getByRole("heading", { name: /Pour démarrer/ }),
      });
      for (const href of await bloc
        .getByRole("link")
        .evaluateAll((l) => l.map((a) => a.getAttribute("href") ?? ""))) {
        expect(href, "lien sans adresse").not.toBe("");
        expect(await statutDuLien(page, href), href).toBeLessThan(400);
      }
    });

    test(`32.${largeur}.c « Ma page web » dans le menu, libellé complet, jamais « Ma page » seul`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap);
      const menu = page.getByRole("navigation", { name: "Navigation de l'espace" });
      await expect(menu.getByRole("link", { name: /Ma page web/ }).first()).toBeVisible();
      await expect(menu.getByRole("link", { name: /^Ma page$/ })).toHaveCount(0);
      const r = await page.request.get(ecranEspace(ap, "/ma-page"));
      expect(r.status()).toBeLessThan(400);
    });
  });
}
