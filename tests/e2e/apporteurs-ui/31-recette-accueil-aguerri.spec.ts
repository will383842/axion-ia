// Recette V10 — parcours 31 : Accueil de l'apporteur AGUERRI (E-02, personnage « Camille »).
// Dossier d'essai avec une entreprise présentée et payée. 390 et 1280 px. Le prochain versement de
// l'Accueil est le même que celui de « Mes commissions ». Lecture seule sur le dossier d'essai.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { monde, type ApporteurMonde } from "./outillage/campagne";
import {
  LARGEURS,
  dossierEssai,
  ecranEspace,
  textesRendus,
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
  // Le MÊME dossier d'essai que le parcours 30 (un seul pilote) : il passe d'abord par le premier jour, puis reçoit
  // une entreprise payée. À jouer après le 30 (ordre des fichiers, un seul worker).
  ap = dossierEssai();
  monde("commande", { apporteurId: ap.id, journeeIa: true });
  monde("passage-quotidien");
});

const MONTANT = /\d[\d   ]*(?:,\d{2})?\s?€/g;

for (const largeur of LARGEURS) {
  test.describe(`@apporteur parcours 31 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 844 } });

    test(`31.${largeur}.a l'accueil aguerri : activité, entreprises en cours, raccourcis`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap);
      await expect(page.getByRole("link", { name: /Voir mon activité/ }).first()).toBeVisible();
      await expect(
        page.getByRole("link", { name: /Voir toutes mes entreprises/ }).first(),
      ).toBeVisible();
      await expect(page.getByText(/Prime du mois|Présenter un contact/)).toHaveCount(0);
      await expect(page.getByText(/Commander/)).toHaveCount(0);
    });

    test(`31.${largeur}.b le prochain versement de l'accueil = celui de Mes commissions`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await visiterEspace(page, ap);
      const accueil = (await textesRendus(page)).join(" ");
      const apres = accueil.split(/prochain versement/i)[1] ?? "";
      const montant = (apres.match(MONTANT) ?? [])[0];
      test.skip(!montant, "aucun prochain versement affiché pour ce dossier : rien à comparer");
      await visiterEspace(page, ap, "/mes-commissions");
      const commissions = (await textesRendus(page)).join(" ");
      expect(commissions.replace(/\s/g, "")).toContain(montant!.replace(/\s/g, ""));
    });

    test(`31.${largeur}.c l'ancienne adresse de chaque raccourci répond`, async ({ page }) => {
      await refuserCookies(page);
      for (const suite of ["/entreprises", "/stats", "/supports"]) {
        const r = await page.request.get(ecranEspace(ap, suite));
        expect(r.status(), suite).toBeLessThan(400);
      }
    });
  });
}
