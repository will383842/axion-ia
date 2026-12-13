/**
 * « VOIR EN TANT QUE » — la garde d'un acte réservé à l'apporteur, pour les Server Actions de l'espace.
 *
 * Rend le message de refus (en français, à afficher tel quel) si la requête est un emprunt d'un
 * apporteur RÉEL et que l'acte est interdit (voir `acteInterditEnEmprunt`, `verification.ts`) ; `null`
 * sinon (lien personnel de l'apporteur, dossier d'ESSAI, pas d'emprunt valide). N'écrit rien, n'envoie
 * rien. `verification.ts` n'est chargé que pour un emprunt : le lien d'un apporteur ne paie rien.
 */

import { JETON_EMPRUNT } from "./jeton-emprunt";
import { MESSAGE_ACTE_EMPRUNT } from "./message-signature";
import type { ActeInterditEnEmprunt } from "./verification";

export async function refusActeEnEmprunt(
  apporteurId: string,
  jeton: string,
  acte: ActeInterditEnEmprunt,
): Promise<string | null> {
  if (jeton !== JETON_EMPRUNT) return null;
  const { acteInterditEnEmprunt } = await import("./verification");
  return (await acteInterditEnEmprunt(apporteurId, acte)) ? MESSAGE_ACTE_EMPRUNT : null;
}
