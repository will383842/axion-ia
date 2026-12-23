import "server-only";

import { lireToutesVersions } from "./textes/lecture";

/**
 * Vrai si, pour AU MOINS UNE question, Will a enregistré une version qui change le sens
 * (`version = "will"`, `changeLeFond`, en vigueur) APRÈS la dernière ligne `origine` ou `personne`
 * DE CETTE QUESTION (par question, pas globalement). Lu par la mise en ligne (PUB-1b) pour dire,
 * dans l'e-mail « Votre page est en ligne », que des corrections ont été faites.
 */
export async function pageModifieeSurLeFond(memberId: string): Promise<boolean> {
  const parQuestion = await lireToutesVersions(memberId);
  for (const lignes of Object.values(parQuestion)) {
    let derniereDeLaPersonne = 0;
    for (const l of lignes) {
      if (l.version === "origine" || l.version === "personne") {
        derniereDeLaPersonne = Math.max(derniereDeLaPersonne, l.creeLe.getTime());
      }
    }
    const aUneVersionDeWill = lignes.some(
      (l) =>
        l.version === "will" &&
        l.changeLeFond &&
        l.statut === "en_vigueur" &&
        l.creeLe.getTime() > derniereDeLaPersonne,
    );
    if (aUneVersionDeWill) return true;
  }
  return false;
}
