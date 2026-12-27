/** Les trois textes de la rémunération (plan 12, B.1), construits avec les chiffres lus. Mot pour mot. */
import { COMMISSION_QUALITATIVE } from "@/content/recrutement/commission-publique";

import type { ChiffresPages } from "./chiffres";

export const PHRASE_SANS_MONTANT = `Une commission sur chaque Journée IA payée, détaillée dans votre contrat.`;

export function formuleLongue(c: ChiffresPages): string {
  if (!c.affiches) return PHRASE_SANS_MONTANT;
  return `À titre indicatif, selon le contrat\u00a0: ${c.commission}\u00a0HT par Journée IA payée par le client, et ${c.taux} du montant HT des frais de mise en service payés par le client.`;
}

export function formuleCourte(c: ChiffresPages): string {
  if (!c.affiches) return PHRASE_SANS_MONTANT;
  return `${c.commission}\u00a0HT par Journée IA payée et ${c.taux} des frais de mise en service payés, à titre indicatif, selon le contrat.`;
}

/** Deux paragraphes (40 mots au plus chacun), aux mots exacts du plan 12. */
export function conditions(c: ChiffresPages): readonly string[] {
  if (!c.affiches) return [COMMISSION_QUALITATIVE.prudence];
  return [
    "La commission est due quand le client a payé toute sa facture. Si le client reçoit un avoir total, la commission est annulée ; un avoir partiel la réduit au prorata.",
    "Une remise au client réduit le forfait en proportion. Les montants sont hors taxes et avant vos cotisations. Il faut un SIREN actif pour signer.",
  ];
}
