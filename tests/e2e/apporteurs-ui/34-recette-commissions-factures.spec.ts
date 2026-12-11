// Recette V10 — parcours 34 : commissions et factures (E-05, E-05b, E-05c). Sous-onglets, « Pourquoi ce montant ? »,
// factures et relevés, grille de commissions, remboursement dit sans peur (le cas normal d'abord). Aucune « Prime du
// mois ». Un numéro de pièce inconnu répond 404 (IDOR). 390 et 1280 px, dossier d'essai, lecture seule.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import type { ApporteurMonde } from "./outillage/campagne";

import { LARGEURS, dossierEssai, ecranEspace, visiterEspace } from "./outillage/recette-v10";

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
  test.describe(`@apporteur parcours 34 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 844 } });

    for (const [lettre, suite] of [
      ["a", "/mes-commissions"],
      ["b", "/factures"],
      ["c", "/commissions"],
    ] as const) {
      test(`34.${largeur}.${lettre} ${suite} : contrôles automatiques, aucun challenge`, async ({
        page,
      }) => {
        await refuserCookies(page);
        await visiterEspace(page, ap, suite);
        await expect(
          page.getByText(/Prime du mois|Présenter un contact|Règlement à accepter/),
        ).toHaveCount(0);
        await expect(page.getByRole("navigation", { name: "Dans cette rubrique" })).toBeVisible();
      });
    }

    test(`34.${largeur}.d « Pourquoi ce montant ? » s'ouvre sans donnée interne`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap, "/mes-commissions");
      const pourquoi = page.getByText(/Pourquoi ce montant \?/).first();
      test.skip(
        !(await pourquoi.isVisible().catch(() => false)),
        "aucune ligne de commission sur ce dossier : rien à déplier",
      );
      await pourquoi.click();
      await expect(page.getByText(/commissionId|cuid|uuid|prisma/i)).toHaveCount(0);
    });

    test(`34.${largeur}.e un numéro de facture ou de relevé inconnu répond 404`, async ({
      page,
    }) => {
      await refuserCookies(page);
      for (const suite of ["/factures/F-INCONNUE-0000", "/releves/2099-01"]) {
        const r = await page.request.get(ecranEspace(ap, suite));
        expect(r.status(), suite).toBe(404);
      }
    });
  });
}
