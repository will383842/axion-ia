/**
 * Date des pages GÉNÉRIQUES de l'équipe (module pur, sans import), lue par les plans du site et par la page.
 *
 * `REVISION_GABARIT_GENERIQUE` : dernier changement important du gabarit de ces pages, ici leur passage de
 * `noindex` à `index` (PR 4402, commit 96799c623b, fusionnée le 22/12/2026 à 05:01 UTC). À changer SEULEMENT
 * lors d'un vrai changement du gabarit ou de l'indexation : jamais la date du jour, jamais la date du build.
 * Limite connue : un retour en `index` par l'interrupteur, ou un changement de la fiche locale, ne change pas
 * cette date.
 */
export const REVISION_GABARIT_GENERIQUE = "2026-12-22T05:01:45.000Z";

/** La plus récente entre la mise en ligne de la page et la révision du gabarit. */
export function dateMajPageGenerique(provisoireEnLigneAt: Date): Date {
  const revision = new Date(REVISION_GABARIT_GENERIQUE);
  return provisoireEnLigneAt > revision ? provisoireEnLigneAt : revision;
}
