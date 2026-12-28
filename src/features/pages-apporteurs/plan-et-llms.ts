/**
 * Ce que le plan du site et `llms.txt` ajouteront (diff à proposer à leur session, plan 13, B.9). Listes VIDES tant
 * que tout est fermé.
 */
import { SITE_URL } from "@/lib/site-url";

import { chiffresPages } from "./chiffres";
import { imageDuGuide } from "./images/image-page";
import { developper } from "./jetons";
import { cheminPage } from "./liens";
import { etatReel, pagesOuvertes, type EtatPublication } from "./publication";

export async function entreesPlan(etat: EtatPublication = etatReel()) {
  return (await pagesOuvertes(etat)).map(({ page }) => {
    const image = imageDuGuide(page.slug);
    return {
      loc: `${SITE_URL}${cheminPage(page.slug)}`,
      lastmod: page.misAJour,
      ...(image ? { image: `${SITE_URL}${image.chemin}` } : {}),
    };
  });
}

export async function lignesLlms(etat: EtatPublication = etatReel()): Promise<string[]> {
  const c = chiffresPages(etat.montants);
  return (await pagesOuvertes(etat)).map(({ page }) => {
    const p = developper(page, c);
    return `- [${p.titre}](${SITE_URL}${cheminPage(p.slug)}) : ${p.reponse}`;
  });
}
