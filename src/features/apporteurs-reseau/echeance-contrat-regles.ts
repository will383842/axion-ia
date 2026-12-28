// Réseau d'apporteurs — QUELLE échéance le contrat d'un apporteur promet pour une somme. Module PUR.
//
// Contrat 2.13, signé d'origine ou par avenant : au plus tard le 10 du mois qui suit le mois du
// paiement complet du client. Par avenant, la règle ne vaut que pour les paiements reçus à partir du
// 1er du mois qui suit sa prise d'effet. Sinon, et dès que quelque chose est illisible : 30 jours.

import { avenantsDeVersion, versionContratAtteint } from "./regle-attribution";
import { versionContratSignee } from "./regles";
import { moisDuPaiement } from "./versement-mensuel-regles";

export type RegleEcheance = "trente_jours" | "dix_du_mois_suivant";

const VERSION_DU_10 = "2.13";

export interface ContratLu {
  /** `apporteurReseau.signatureApporteur`. */
  signature: unknown;
  /** Les avenants ENREGISTRÉS de l'apporteur. */
  avenants: unknown;
}

/** La règle au 10 peut-elle concerner ce contrat, pour une somme ou une autre ? */
export function contratAuDix(c: ContratLu): boolean {
  return (
    versionContratAtteint(versionContratSignee(c.signature), VERSION_DU_10) ||
    avenantsDeVersion(c.avenants, VERSION_DU_10).length > 0
  );
}

/** `datePaiement` : le paiement complet du client ; inconnu (`null`) : avenant = 30 jours. */
export function regleEcheance(c: ContratLu, datePaiement: Date | null): RegleEcheance {
  if (versionContratAtteint(versionContratSignee(c.signature), VERSION_DU_10))
    return "dix_du_mois_suivant";
  const premier = avenantsDeVersion(c.avenants, VERSION_DU_10)[0];
  if (!premier || !datePaiement) return "trente_jours";
  return moisDuPaiement(datePaiement) > moisDuPaiement(premier.effet)
    ? "dix_du_mois_suivant"
    : "trente_jours";
}
