/**
 * Interrupteur de la déduction de la Journée IA : `qualiopi.devis_deduction_journee_ia.actif`.
 * Lu À L'APPEL (jamais au chargement du module). Clé absente = éteint.
 *
 * Éteint : aucune proposition, aucune ligne ajoutée. Une ligne déjà présente sur un devis émis reste
 * imprimée et facturée (une pièce émise ne se réécrit jamais). Le plan nomme la clé
 * `qualiopi.devis.deduction_journee_ia.actif`, mais `cleInterrupteurQualiopi` n'accepte que
 * `[a-z0-9_]` dans le lot : le point est donc remplacé par un souligné.
 *
 * Allumage (PR D8) : sur décision de Williams uniquement.
 */
import { estActifPour, lireInterrupteurQualiopi } from "../../socle/interrupteurs";

export const LOT_DEVIS_DEDUCTION_JOURNEE_IA = "devis_deduction_journee_ia";

type ClientLecture = Parameters<typeof lireInterrupteurQualiopi>[1];

/** La déduction agit-elle ? `cible` : la fiche d'essai éventuelle (état « essai »). Ne lève jamais. */
export async function deductionJourneeIaActive(
  client?: ClientLecture,
  cible: { readonly estTestInterne: boolean } | null = null,
): Promise<boolean> {
  const etat = await lireInterrupteurQualiopi(LOT_DEVIS_DEDUCTION_JOURNEE_IA, client);
  return estActifPour(etat, cible);
}
