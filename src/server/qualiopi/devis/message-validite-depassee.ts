/**
 * Refus « validité du devis passée » : le message indique un chemin qui existe à l'écran.
 *
 * Quand l'estimation d'un tiers est figée (`devisAEstimationTiersFigee`), la fiche ne propose ni le
 * champ « Valable jusqu'au » ni « Prolonger la validité… ». Restent alors « Corriger et renvoyer »
 * (devis envoyé ou expiré, la nouvelle version reçoit une nouvelle date) ou, pour un brouillon
 * (que l'écran de correction refuse d'ouvrir), la création d'un nouveau devis.
 */

import { devisAEstimationTiersFigee } from "@/components/admin/qualiopi/devis-validite";

export type DevisPourValidite = Parameters<typeof devisAEstimationTiersFigee>[0];

const POURQUOI =
  "Cette date ne se change pas sur ce devis : le montant réglé par un tiers a été estimé avec elle.";

/** Devis encore en brouillon. `suite` : le geste à faire une fois la date prolongée. */
export function messageValiditeBrouillon(devis: DevisPourValidite, suite = ""): string {
  return devisAEstimationTiersFigee(devis)
    ? `La date de validité de ce devis est passée. ${POURQUOI} Créez un nouveau devis.`
    : `La date de validité de ce devis est passée : prolongez-la sur la fiche du devis, puis ${suite}.`;
}

/** Devis déjà envoyé ou expiré. `suite` : le geste à faire une fois la date prolongée. */
export function messageValiditeEnvoye(devis: DevisPourValidite, suite = ""): string {
  return devisAEstimationTiersFigee(devis)
    ? `La date de validité de ce devis est passée. ${POURQUOI} Sur la fiche du devis, cliquez sur « Corriger et renvoyer », puis envoyez la nouvelle version depuis sa fiche.`
    : `La date de validité de ce devis est passée : prolongez-la sur la fiche du devis, puis ${suite}.`;
}
