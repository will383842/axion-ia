// Gestes de l'espace « Ma page » v2 (libellés exacts de textes-v2.ts / FormulaireMaPageV2.tsx).
import { expect, type Page } from "@playwright/test";

import { photoValide } from "./photo-essai";

export interface Reponses {
  prenom: string;
  genre: "collaboratrice" | "collaborateur";
  lieu: string;
  afficherVille: boolean;
  secteurs: readonly string[];
  secteurAutre?: string;
  avecPhoto?: boolean;
  accord?: boolean;
}

const PRESENTATION =
  "Après quinze ans dans le négoce de matériaux, je connais les dirigeants de PME de ma région, " +
  "leurs journées chargées et leurs priorités. Je les écoute, je repère avec eux les tâches qui " +
  "prennent trop de temps et je leur présente Axion-IA.com quand l'IA peut vraiment les aider. " +
  "Texte d'essai rédigé pour la recette du 10/12, retiré le jour même.";

async function remplirSiPresent(page: Page, nom: string, valeur: string): Promise<void> {
  const champ = page.locator(`[name="${nom}"]`).first();
  if ((await champ.count()) > 0 && (await champ.isVisible())) await champ.fill(valeur);
}

export async function ouvrirMaPage(page: Page, chemin: string): Promise<void> {
  const r = await page.goto(chemin);
  expect(r?.status(), `Ma page ${chemin}`).toBe(200);
  expect((r?.headers()["x-robots-tag"] ?? "").toLowerCase()).toContain("noindex");
  await expect(page.getByRole("heading", { name: /Ma page sur le site/ })).toBeVisible();
}

/**
 * Un dossier dont la page est déjà « prête » n'affiche plus le formulaire : l'écran propose
 * « Modifier mes réponses ». Les dossiers d'essai sont rejoués, donc on l'ouvre s'il est là.
 */
export async function ouvrirFormulaire(page: Page): Promise<void> {
  const modifier = page
    .getByRole("link", { name: "Modifier mes réponses" })
    .or(page.getByRole("button", { name: "Modifier mes réponses" }))
    .first();
  if (await modifier.isVisible()) {
    await modifier.click();
    await page.waitForLoadState("domcontentloaded");
  }
  await expect(page.locator('input[name="q_presenteeComme"]').first()).toBeVisible();
}

/** Vide le formulaire : le brouillon est gardé d'un test à l'autre, rien ne doit être supposé. */
export async function viderFormulaire(page: Page): Promise<void> {
  for (const nom of [
    "q_prenom",
    "q_lieu",
    "q_intitule",
    "q_presentation",
    "q_etape_1_periode",
    "q_etape_1_texte",
    "q_secteur_autre",
    "q_secteur_1_phrase",
    "q_chemin_ia",
    "q_pourquoi_axion",
  ]) {
    await remplirSiPresent(page, nom, "");
  }
  const cases = page.locator('input[name="q_secteurs_choix"]');
  for (let i = 0; i < (await cases.count()); i += 1) await cases.nth(i).setChecked(false);
  await page.locator('input[name="accord"]').setChecked(false);
}

export async function remplir(page: Page, r: Reponses): Promise<void> {
  await remplirSiPresent(page, "q_prenom", r.prenom);
  await page.locator(`input[name="q_presenteeComme"][value="${r.genre}"]`).check();
  await remplirSiPresent(page, "q_lieu", r.lieu);
  const caseVille = page.locator('input[name="afficherVille"]');
  if ((await caseVille.count()) > 0) await caseVille.setChecked(r.afficherVille);
  await remplirSiPresent(
    page,
    "q_intitule",
    "J'aide les dirigeants de PME à voir où l'IA leur fait gagner du temps",
  );
  await remplirSiPresent(page, "q_presentation", PRESENTATION);
  await remplirSiPresent(page, "q_etape_1_periode", "2009 – 2024");
  await remplirSiPresent(
    page,
    "q_etape_1_texte",
    "Responsable d'agence dans le négoce de matériaux",
  );
  // Le brouillon gardé a pu cocher d'autres secteurs : on pose exactement ceux demandés.
  const cases = page.locator('input[name="q_secteurs_choix"]');
  for (let i = 0; i < (await cases.count()); i += 1) {
    const c = cases.nth(i);
    await c.setChecked(r.secteurs.includes((await c.getAttribute("value")) ?? ""));
  }
  if (r.secteurAutre !== undefined) await remplirSiPresent(page, "q_secteur_autre", r.secteurAutre);
  await remplirSiPresent(
    page,
    "q_secteur_1_phrase",
    "Je connais bien les entreprises de ce secteur, leurs devis, leurs plannings et leurs équipes de terrain.",
  );
  await remplirSiPresent(
    page,
    "q_chemin_ia",
    "J'utilise l'IA chaque semaine pour préparer mes rendez-vous et résumer mes notes. J'ai vu le temps " +
      "gagné et je veux que les dirigeants que je connais en profitent aussi.",
  );
  await remplirSiPresent(
    page,
    "q_pourquoi_axion",
    "Parce que l'équipe prend le temps d'expliquer, sans jargon, et propose des solutions concrètes aux PME.",
  );
  if (r.avecPhoto !== false) {
    await page.locator('input[type="file"][name="photo"]').setInputFiles(await photoValide());
    // Réduction côté navigateur : attendre la fin de « Préparation de la photo… ».
    await expect(page.getByText("Préparation de la photo…")).toHaveCount(0, { timeout: 30_000 });
  }
  await page.locator('input[name="accord"]').setChecked(r.accord !== false);
}

export async function enregistrerBrouillon(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Enregistrer et continuer plus tard" }).click();
  await expect(page.getByText("Vos réponses sont enregistrées.")).toBeVisible();
}

export async function preparer(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Préparer ma page" }).click();
  await page.waitForLoadState("domcontentloaded");
}

/** Recharge jusqu'à « Votre page est prête » (rédaction par le worker, jusqu'à 4 min). */
export async function attendrePagePrete(page: Page): Promise<void> {
  await expect(async () => {
    await page.reload();
    await expect(page.getByText(/Votre page est prête/)).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 240_000, intervals: [10_000] });
}

export async function validerApercu(page: Page): Promise<void> {
  await page.getByRole("link", { name: "Voir l'aperçu de ma page" }).click();
  await expect(page.getByText("Aperçu : votre page n'est pas encore en ligne.")).toBeVisible();
  await page.goBack();
  await page.getByRole("button", { name: "C'est bon pour moi, envoyer à Axion-IA.com" }).click();
  await expect(page.getByText(/Votre page est chez Axion-IA\.com/)).toBeVisible();
}
