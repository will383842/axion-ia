import { PasDeMessage } from "./PasDeMessage";

/**
 * Ce qui suit la réponse neutre du formulaire. Ne dépend d'AUCUNE donnée : le rendu est le même
 * pour une adresse connue, inconnue ou refusée. Serveur.
 */
export function LienEnvoye() {
  return <PasDeMessage />;
}
