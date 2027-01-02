/**
 * Challenges d'apporteurs — la « Carte de l'année » (lot 5-E4), règles PURES propres au niveau `annuel`.
 * Atteint par le WORKER (aucun `server-only`, aucune base).
 *
 * Son règlement promet un versement à chaque niveau, sans attendre la fin de l'année : la prime naît au
 * franchissement, est recomptée à chaque passage et complétée niveau par niveau. Les Journées se comptent
 * dans l'ordre où le client les paie en entier, pas dans l'ordre des factures.
 *
 * Le constat ne s'en sert que si `APPORTEUR_CHALLENGES_PALIERS_ENABLED` est allumé.
 */
import { niveauDe } from "./challenge-paliers";
import {
  dernierJourDeCreation,
  periodeLongue,
  reglementDateChaqueNiveau,
  type Fenetre,
} from "./challenge-regles";

export const estCarteDeLAnnee = (c: { niveau?: string | null }): boolean =>
  niveauDe(c) === "annuel";

/**
 * Un versement par niveau, sans attendre la fin : la Carte de l'année, et tout temps fort de plus de deux
 * mois (contrat, article 4.8.5) ou dont le règlement écrit « chaque niveau a sa propre date ». Une prime née
 * après la fin serait versée après la date promise.
 */
export const naitAuFranchissement = (c: {
  niveau?: string | null;
  reglement: string;
  debutLe: Date;
  finLe: Date;
  /** Challenge réservé : la prime naît dès que le client a payé, mensuel compris. */
  reserveApresId: string | null;
}): boolean =>
  !!c.reserveApresId ||
  estCarteDeLAnnee(c) ||
  (niveauDe(c) === "temps_fort" &&
    (reglementDateChaqueNiveau(c.reglement) ||
      periodeLongue(c.debutLe.toISOString().slice(0, 10), c.finLe.toISOString().slice(0, 10))));

/** La prime peut naître dès le premier jour, puis jusqu'au dernier jour de rattrapage. */
export function creationCarteOuverte(f: Fenetre, aujourdhui: string): boolean {
  return aujourdhui >= f.debutLe && aujourdhui <= dernierJourDeCreation(f);
}

type VentePayee = {
  payeeIntegralementLe: string | null;
  jourFacture: string;
  factureId: string;
};

/** L'ordre de comptage : le jour du paiement en entier, puis celui de la facture. */
export function ordreDePaiement(a: VentePayee, b: VentePayee): number {
  return (
    (a.payeeIntegralementLe ?? "").localeCompare(b.payeeIntegralementLe ?? "") ||
    a.jourFacture.localeCompare(b.jourFacture) ||
    a.factureId.localeCompare(b.factureId)
  );
}
