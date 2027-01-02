/**
 * Ce que le plan du site, `llms.txt` et `llms-full.txt` ajoutent. Listes VIDES tant que tout est fermé.
 */
import { SITE_URL } from "@/lib/site-url";

import { chiffresPages } from "./chiffres";
import { imageDuGuide } from "./images/image-page";
import { developper } from "./jetons";
import { cheminPage } from "./liens";
import { etatReel, pagesOuvertes, type EtatPublication } from "./publication";
import { lireEnCeMoment, miseAJourDesChallenges, SLUG_CHALLENGES } from "./seo";

export async function entreesPlan(etat: EtatPublication = etatReel()) {
  return Promise.all(
    (await pagesOuvertes(etat)).map(async ({ page }) => {
      const image = imageDuGuide(page.slug);
      return {
        loc: `${SITE_URL}${cheminPage(page.slug)}`,
        lastmod:
          page.slug === SLUG_CHALLENGES
            ? miseAJourDesChallenges(page.misAJour, await lireEnCeMoment())
            : page.misAJour,
        ...(image ? { image: `${SITE_URL}${image.chemin}` } : {}),
      };
    }),
  );
}

/** Les fichiers pour les IA ne portent aucun montant hors Journée IA (garde R7) : la page, elle, montre le calcul. */
const REPONSE_SANS_MONTANT =
  "À titre indicatif, selon le contrat : la commission et le calcul complet sont sur la page.";

export async function lignesLlms(
  etat: EtatPublication = etatReel(),
  siteUrl: string = SITE_URL,
): Promise<string[]> {
  const c = chiffresPages(etat.montants);
  return (await pagesOuvertes(etat)).map(({ page }) => {
    const p = developper(page, c);
    const reponse = page.reponse.includes("{{") ? REPONSE_SANS_MONTANT : p.reponse;
    return `- [${p.titre}](${siteUrl}${cheminPage(p.slug)}): ${reponse}`;
  });
}
