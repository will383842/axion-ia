// PERSONA 3 — Apporteur pressé qui se trompe. Dossier d'essai n° 3. Toutes les actions ÉCRIVENT
// (brouillon / préparation refusée) : E2E_PROD_ECRITURE=1 obligatoire. Limite : 30 envois par heure et par dossier.
import { expect, test } from "@playwright/test";

import { exigerDossier, exigerEcriture } from "./dossiers-essai";
import { ouvrirFormulaire, ouvrirMaPage, preparer, remplir, viderFormulaire } from "./ma-page";
import { photoIllisibleLourde, photoTropPetite } from "./photo-essai";

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "ordinateur", "Joué une fois, sur ordinateur.");
  exigerEcriture();
});

test("tout vide : la liste de ce qui manque s'affiche, avec des liens", async ({ page }) => {
  const d = exigerDossier(3);
  await ouvrirMaPage(page, d.maPage);
  await ouvrirFormulaire(page);
  // Le brouillon est gardé d'un test à l'autre : on vide d'abord ce que ce test veut vide.
  const prenomVisible = await page.locator('[name="q_prenom"]').first().isVisible();
  await viderFormulaire(page);
  await preparer(page);
  await expect(
    page.getByText("Il manque quelques éléments pour préparer votre page :"),
  ).toBeVisible();
  // Le prénom n'est vide que si le champ est proposé ; la photo du brouillon peut être gardée.
  if (prenomVisible) {
    await expect(
      page.getByText("Indiquez votre prénom seulement, sans votre nom de famille."),
    ).toBeVisible();
  }
  await expect(
    page.getByText("Pour publier votre page, cochez la case de l'accord de publication."),
  ).toBeVisible();
});

test("« Autre » coché sans précision : refusé", async ({ page }) => {
  const d = exigerDossier(3);
  await ouvrirMaPage(page, d.maPage);
  await ouvrirFormulaire(page);
  await remplir(page, {
    prenom: "Léa",
    genre: "collaboratrice",
    lieu: "Nantes",
    afficherVille: false,
    secteurs: ["Hôtellerie", "Autre"],
    secteurAutre: "",
  });
  await preparer(page);
  await expect(page.getByText("Précisez votre secteur.")).toBeVisible();
});

test("un seul secteur : refusé (2 à 5)", async ({ page }) => {
  const d = exigerDossier(3);
  await ouvrirMaPage(page, d.maPage);
  await ouvrirFormulaire(page);
  await remplir(page, {
    prenom: "Léa",
    genre: "collaboratrice",
    lieu: "Nantes",
    afficherVille: false,
    secteurs: ["Hôtellerie"],
  });
  await preparer(page);
  await expect(page.getByText(/Cochez de 2 à 5 secteurs|Précisez votre secteur/)).toBeVisible();
});

test("photo illisible de 6 Mo, puis photo trop petite : messages clairs", async ({ page }) => {
  const d = exigerDossier(3);
  await ouvrirMaPage(page, d.maPage);
  await ouvrirFormulaire(page);
  const champ = page.locator('input[type="file"][name="photo"]');
  await champ.setInputFiles(await photoIllisibleLourde());
  await expect(page.getByText(/dépasse 5 Mo|n'a pas pu être lue/)).toBeVisible({ timeout: 20_000 });
  await page.goto(d.maPage);
  await ouvrirFormulaire(page);
  await page.locator('input[type="file"][name="photo"]').setInputFiles(await photoTropPetite());
  await page.getByRole("button", { name: "Enregistrer et continuer plus tard" }).click();
  await expect(page.getByText(/trop petite|n'a pas pu être lue/)).toBeVisible({ timeout: 20_000 });
});

test("double clic sur « Préparer ma page » : aucune page d'erreur", async ({ page }) => {
  const d = exigerDossier(3);
  await ouvrirMaPage(page, d.maPage);
  await ouvrirFormulaire(page);
  await remplir(page, {
    prenom: "Léa",
    genre: "collaboratrice",
    lieu: "Nantes",
    afficherVille: false,
    secteurs: ["Hôtellerie", "Tourisme et loisirs"],
  });
  await page.getByRole("button", { name: "Préparer ma page" }).dblclick();
  await page.waitForLoadState("domcontentloaded");
  await expect(page.getByText(/n'a pas pu être enregistrée|Application error|500/)).toHaveCount(0);
  await expect(page.getByText(/Nous préparons votre page|Votre page est prête/)).toBeVisible({
    timeout: 30_000,
  });
});
