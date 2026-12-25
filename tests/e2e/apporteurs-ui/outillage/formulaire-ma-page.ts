// Fonctions de page PURES du formulaire « Ma page » v2 (aucun accès base, aucun import de
// `pages-collaborateurs/outils`, dont la garde s'exécute au chargement). Partagé par les essais
// « Pages collaborateurs » (réexport dans `bout-en-bout-outils.ts`) et par les spécs apporteurs.
import type { Locator, Page } from "@playwright/test";
import sharp from "sharp";

export async function photoFictive(chemin: string): Promise<string> {
  await sharp({
    create: { width: 1200, height: 1500, channels: 3, background: { r: 200, g: 190, b: 180 } },
  })
    .composite([
      {
        input: Buffer.from(
          '<svg width="1200" height="1500"><circle cx="600" cy="560" r="260" fill="#d9a98a"/><rect x="300" y="850" width="600" height="650" rx="200" fill="#2a2520"/><circle cx="510" cy="520" r="28" fill="#222"/><circle cx="690" cy="520" r="28" fill="#222"/></svg>',
        ),
      },
    ])
    .jpeg({ quality: 90 })
    .toFile(chemin);
  return chemin;
}

export const LONG = (n: number, base: string): string =>
  (base + " ").repeat(Math.ceil(n / (base.length + 1))).slice(0, n);

export interface Reponses {
  prenom: string;
  genre: "Collaboratrice" | "Collaborateur";
  lieu: string;
  afficherVille: boolean;
  secteurs: number;
}

/**
 * Le formulaire « Ma page » v2 est un ASSISTANT À ÉTAPES (Photo, Vous, Présentation, Parcours, Secteurs, IA,
 * Région, Terrain, Pour finir, Accord) : un champ d'une autre étape n'est pas visible. On clique « Suivant → »
 * jusqu'à ce que le champ visé le soit (le champ reste dans le HTML, il est seulement masqué).
 */
export async function atteindre(page: Page, champ: Locator): Promise<Locator> {
  for (let i = 0; i < 14; i++) {
    if (
      await champ
        .first()
        .isVisible()
        .catch(() => false)
    )
      return champ.first();
    const suivant = page.getByRole("button", { name: /Suivant/ });
    if (!(await suivant.isVisible().catch(() => false))) break;
    await suivant.click();
    await page.waitForTimeout(300);
  }
  return champ.first();
}

export const remplirChamp = async (page: Page, selecteur: string, valeur: string): Promise<void> =>
  (await atteindre(page, page.locator(selecteur))).fill(valeur);

/** Présentation en TROIS paragraphes courts (la charte limite un paragraphe à 40 mots) ; minimum : `MINIMUMS_MA_PAGE_V2`. */
export const PRESENTATION_EN_TROIS_PARAGRAPHES = [
  "J'ai travaillé vingt ans auprès de dirigeants de petites entreprises.",
  "J'aime écouter les artisans de ma région et leur expliquer simplement ce que l'IA change dans leur quotidien.",
  "Je prends le temps de comprendre leur métier avant de proposer quoi que ce soit, sans jamais promettre l'impossible.",
].join("\n\n");

/** Remplit le formulaire « Ma page » v2 (champs `q_*`), étape après étape. */
export async function remplirFormulaire(page: Page, r: Reponses, photo: string): Promise<void> {
  await page.locator('input[name="photo"]').setInputFiles(photo);
  await remplirChamp(page, "#q-prenom", r.prenom);
  await (await atteindre(page, page.getByLabel(r.genre, { exact: true }))).check({ force: true });
  await remplirChamp(page, "#q-lieu", r.lieu);
  const ville = await atteindre(page, page.locator('input[name="afficherVille"]'));
  if (r.afficherVille) await ville.check();
  else await ville.uncheck();
  await remplirChamp(page, "#q-intitule", "Je connais les artisans de ma région depuis vingt ans.");
  await remplirChamp(page, "#q-presentation", PRESENTATION_EN_TROIS_PARAGRAPHES);
  await remplirChamp(page, "#q-etape_1_periode", "2004 à 2014");
  await remplirChamp(
    page,
    "#q-etape_1_texte",
    "Commerciale dans une entreprise de matériel, à Lyon.",
  );
  const secteurs = ["Bâtiment", "Santé", "Commerce"];
  for (let i = 1; i <= r.secteurs; i++) {
    await remplirChamp(page, `#q-secteur_${i}_nom`, secteurs[i - 1]!);
    await remplirChamp(
      page,
      `#q-secteur_${i}_phrase`,
      "Des journées bien remplies, des devis à faire et peu de temps pour la paperasse.",
    );
  }
  await remplirChamp(
    page,
    "#q-chemin_ia",
    LONG(
      200,
      "Un client m'a montré comment il gagnait deux heures par jour grâce à l'IA, et cela m'a donné envie de comprendre.",
    ),
  );
  await remplirChamp(
    page,
    "#q-pourquoi_axion",
    LONG(
      120,
      "Parce que l'on m'a expliqué les choses simplement et sans promesse excessive, avec des exemples concrets.",
    ),
  );
  await (await atteindre(page, page.locator('input[name="accord"]'))).check();
}
