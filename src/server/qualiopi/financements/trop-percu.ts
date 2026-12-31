/**
 * Encaissement plus grand que le reste dû — module PUR (client et serveur).
 * Un vrai trop-perçu existe : il s'enregistre, mais après confirmation.
 */

import { eurosFr } from "./euros-fr";

export interface TropPercu {
  readonly montantCents: number;
  /** Reste dû avant cet encaissement, jamais négatif. */
  readonly resteDuCents: number;
  /** Total déjà encaissé avant cet encaissement. */
  readonly encaisseCents: number;
}

export function phraseTropPercu({ montantCents, resteDuCents, encaisseCents }: TropPercu): string {
  return `Montant saisi : ${eurosFr(montantCents)}. Déjà encaissé : ${eurosFr(encaisseCents)}. Reste dû : ${eurosFr(resteDuCents)}. Trop-perçu : ${eurosFr(montantCents - resteDuCents)}.`;
}

/** Contenu du dialogue de confirmation, commun aux trois écrans d'encaissement. */
export function demandeTropPercu(t: TropPercu): {
  titre: string;
  description: string;
  libelleConfirmer: string;
} {
  return {
    titre: "Enregistrer un trop-perçu ?",
    description: `${phraseTropPercu(t)} Vérifiez le montant : un encaissement ne s'annule pas depuis la console.`,
    libelleConfirmer: "Enregistrer quand même",
  };
}
