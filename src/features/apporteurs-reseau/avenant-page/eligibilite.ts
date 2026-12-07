/**
 * Avenant « Demandes reçues par votre page » (E9a) — éligibilité.
 *
 * Éligible : contrat signé, non résilié (pas de résiliation en cours, donc pas de préavis), non retiré du
 * réseau, et soumis à la règle « par rendez-vous » (`regleDe`). Les contrats 2.6 et antérieurs ne sont PAS
 * éligibles (règle du silence, `regle-attribution.ts`). En préavis : plus de NOUVELLE proposition ; un avenant
 * déjà accepté continue de produire ses effets jusqu'à la date d'effet (art. 11.1 bis).
 *
 * ⚠️ Aucun `server-only` : lu par la console, l'espace et (E9b) le worker.
 */

import { validationParRendezVousActive } from "../interrupteur-rendez-vous";
import { regleDe } from "../regle-attribution";
import { lireResiliationEnCours } from "../resiliation";
import { retraitDe } from "../retrait";
import { lireAvenantEnregistre } from "../avenant/depot";

export interface ApporteurPourAvenantPage {
  id: string;
  statut: string;
  signatureApporteur: unknown;
}

export async function avenantPageEligible(
  apporteur: ApporteurPourAvenantPage,
  maintenant: Date = new Date(),
): Promise<boolean> {
  // Contrat signé, non résilié.
  if (apporteur.statut !== "signe") return false;
  if ((await lireResiliationEnCours(apporteur.id)) !== null) return false;
  // Non retiré du réseau.
  if ((await retraitDe(apporteur.id)) !== null) return false;
  // Soumis à la règle par rendez-vous (verrou de version compris : 2.6 et avant → `null`).
  const avenant = await lireAvenantEnregistre(apporteur.id);
  return (
    regleDe(apporteur.signatureApporteur, validationParRendezVousActive(), avenant, maintenant) ===
    "rendez_vous"
  );
}
