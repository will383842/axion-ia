// Date au plus tard à laquelle un virement en attente d'un examen d'appel est réglé : la plus proche entre
//  · le 15e jour après l'ouverture de l'examen (règle de `examen-appel-delai`) ;
//  · l'échéance de paiement de 30 jours de l'autofacture (règle de `echeancePaiement`).
// Fonction PURE : aucune base, aucune horloge. Une date qui manque donne `null` (l'écran garde alors sa phrase sans date).
import { echeancePaiement } from "@/features/apporteurs-reseau/autofacture-donnees";

import { jourLimiteExamen } from "./examen-appel-delai";

const valide = (d: Date | null | undefined): d is Date =>
  d instanceof Date && !Number.isNaN(d.getTime());

export interface EntreeEcheanceExamen {
  /** Jour d'ouverture de l'examen. */
  ouvertAt: Date | null | undefined;
  /** Jour d'émission de l'autofacture. */
  emissionAutofacture: Date | null | undefined;
  /** Paiement intégral du client, s'il est connu (il peut avancer l'échéance, comme sur le PDF). */
  paiementIntegral?: Date | null | undefined;
  /** Contrat 2.13 : l'échéance de l'autofacture, qui remplace le calcul à 30 jours. */
  echeancePiece?: Date | null | undefined;
  /** Échéance figée sur la pièce, si elle en porte une. */
  echeanceFigee?: Date | null | undefined;
}

/** Les deux dates sont à midi UTC du jour de Paris : comparables entre elles. `null` si l'une des deux manque. */
export function echeanceExamen(e: EntreeEcheanceExamen): Date | null {
  if (!valide(e.ouvertAt) || !valide(e.emissionAutofacture)) return null;
  const quinzieme = new Date(`${jourLimiteExamen(e.ouvertAt)}T12:00:00Z`);
  const trente = valide(e.echeanceFigee)
    ? e.echeanceFigee
    : valide(e.echeancePiece)
      ? e.echeancePiece
      : echeancePaiement(
          e.emissionAutofacture,
          valide(e.paiementIntegral) ? e.paiementIntegral : null,
        );
  return quinzieme.getTime() <= trente.getTime() ? quinzieme : trente;
}
