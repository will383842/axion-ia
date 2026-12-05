// Parcours 13 — la liste des apporteurs de la console (lot 1 de la refonte) : onglets, cartes,
// ouverture d'une fiche, formulaire « Nouvel apporteur » et recherche d'un candidat.
// Données 100 % fictives (apporteurs semés par `monde.ts`). Les boutons destructifs ou qui envoient
// (avenant à tous) sont testés en composant, jamais ici.
import { expect, test } from "@playwright/test";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { refuserCookies } from "./outillage/aides";
import { apporteurMonde, capturer, type ApporteurMonde } from "./outillage/campagne";

test.describe.configure({ timeout: 300_000 });
test.skip(
  process.env["APPORTEUR_BAC_A_SABLE"] !== "1",
  "bac à sable seulement : poser APPORTEUR_BAC_A_SABLE=1",
);
test.use({ viewport: { width: 1280, height: 900 } });

const LISTE = `/fr/${ADMIN_PREFIX}/apporteurs`;
let ap: ApporteurMonde;

test.describe.serial("@apporteur parcours 13 — liste des apporteurs", () => {
  test.beforeAll(() => {
    ap = apporteurMonde("liste");
  });

  test.beforeEach(async ({ page }) => {
    // `describe.configure` ne couvre pas les crochets : la connexion peut attendre 180 s.
    test.setTimeout(300_000);
    await refuserCookies(page);
    await loginAsAdmin(page);
  });

  test("13.1 les onglets mènent chacun à leur liste", async ({ page }) => {
    await page.goto(LISTE);
    await expect(page.getByRole("heading", { level: 1, name: "Apporteurs" })).toBeVisible();
    for (const [libelle, cle] of [
      ["À vérifier", "a_verifier"],
      ["Dossier en cours", "en_cours"],
      ["Retirés", "retires"],
      ["Refusés ou terminés", "fermes"],
      ["Actifs", "actifs"],
    ] as const) {
      // Les cartes de chiffres portent les mêmes libellés : on cible le sélecteur d'onglets
      // (`.admin-filter-tabs`), seul porteur de `aria-current`.
      const onglets = page.locator(".admin-filter-tabs");
      await onglets.getByRole("link", { name: new RegExp(`^${libelle}`) }).click();
      await expect(page).toHaveURL(new RegExp(`onglet=${cle}`));
      await expect(onglets.getByRole("link", { name: new RegExp(`^${libelle}`) })).toHaveAttribute(
        "aria-current",
        "page",
      );
    }
  });

  test("13.2 chaque carte de chiffres ouvre son onglet", async ({ page }) => {
    await page.goto(LISTE);
    for (const [carte, cible] of [
      ["À vérifier", /onglet=a_verifier/],
      ["Dossier en cours", /onglet=en_cours/],
      ["Commissions à verser", /\/apporteurs\/commissions/],
    ] as const) {
      await page.goto(LISTE);
      await page.locator("a", { hasText: carte }).filter({ hasText: /\d/ }).first().click();
      await expect(page).toHaveURL(cible);
    }
  });

  test("13.3 un clic sur le nom ouvre la fiche", async ({ page }) => {
    await page.goto(`${LISTE}?onglet=actifs`);
    await capturer(page, "13-liste-actifs");
    await page.locator(`a[href$="/apporteurs/${ap.id}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`/apporteurs/${ap.id}`));
  });

  test("13.4 « Nouvel apporteur » ouvre le formulaire et la recherche appelle l'action", async ({
    page,
  }) => {
    await page.goto(LISTE);
    await page.getByRole("button", { name: /Nouvel apporteur/ }).click();
    const champ = page.getByLabel("Rechercher une fiche de candidat apporteur");
    await expect(champ).toBeVisible();
    const requete = page.waitForRequest(
      (r) => r.method() === "POST" && r.headers()["next-action"] !== undefined,
    );
    await champ.fill("zzz-introuvable");
    await requete;
  });
});
