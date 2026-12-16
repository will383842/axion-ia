// Aides de la recette S3 (bac à sable local seulement) : remplissage de « Ma page » v2 PAS À PAS.
import "./outils";

import type { Page } from "@playwright/test";

import { LONG } from "./bout-en-bout-outils";

export interface ReponsesPas {
  prenom: string;
  genre: "collaboratrice" | "collaborateur";
  lieu: string;
  afficherVille: boolean;
  secteurs: readonly string[];
}

const suivant = (page: Page) => page.getByRole("button", { name: /Suivant/ }).click();

/** Remplit le parcours étape par étape (une étape visible à la fois) jusqu'à la case d'accord incluse. */
export async function remplirPasAPas(page: Page, r: ReponsesPas, photo: string): Promise<void> {
  await page.locator('input[name="photo"]').setInputFiles(photo);
  await page
    .getByRole("img", { name: /Aperçu de votre photo/ })
    .waitFor({ state: "visible", timeout: 30_000 })
    .catch(() => undefined);
  await suivant(page);
  await page.locator("#q-prenom").fill(r.prenom);
  await page.locator(`input[name="q_presenteeComme"][value="${r.genre}"]`).check();
  await page.locator("#q-lieu").fill(r.lieu);
  const ville = page.locator('input[name="afficherVille"]');
  if (r.afficherVille) await ville.check();
  else await ville.uncheck();
  await page.locator("#q-intitule").fill("Je connais les artisans de ma région depuis vingt ans.");
  await suivant(page);
  await page
    .locator("#q-presentation")
    .fill(
      LONG(
        420,
        "J'ai travaillé vingt ans auprès de dirigeants de petites entreprises, j'aime écouter et expliquer simplement.",
      ),
    );
  await suivant(page);
  await page.locator("#q-etape_1_periode").selectOption({ label: "2004" });
  await page.locator("#q-etape_1_periode-fin-annee").selectOption({ label: "2014" });
  await page
    .locator("#q-etape_1_texte")
    .fill("Commerciale dans une entreprise de matériel, à Lyon.");
  await suivant(page);
  await page.getByText("Étape 5 sur 10").waitFor();
  await page.waitForTimeout(600);
  for (const s of r.secteurs) {
    const lib = page.locator("label").filter({ hasText: s }).first();
    // Un brouillon repris peut déjà avoir la case cochée : on ne la décoche pas.
    if (!(await lib.locator("input").isChecked())) await lib.click();
    await page.waitForTimeout(300);
  }
  await page.locator("#q-secteur_1_phrase").waitFor({ state: "visible", timeout: 10_000 });
  await page
    .locator("#q-secteur_1_phrase")
    .fill("Des journées bien remplies, des devis à faire et peu de temps pour la paperasse.");
  await suivant(page);
  await page
    .locator("#q-chemin_ia")
    .fill(
      LONG(
        200,
        "Un client m'a montré comment il gagnait deux heures par jour grâce à l'IA, et cela m'a donné envie de comprendre.",
      ),
    );
  await page
    .locator("#q-pourquoi_axion")
    .fill(
      LONG(
        120,
        "Parce que l'on m'a expliqué les choses simplement et sans promesse excessive, avec des exemples concrets.",
      ),
    );
  await suivant(page);
  await suivant(page); // région
  await suivant(page); // terrain
  await suivant(page); // pour finir
  await page.locator('input[name="accord"]').check();
}
