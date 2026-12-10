import { TEXTES_ACCES } from "../textes-v10/acces";

import { PasDeMessage } from "./PasDeMessage";

/**
 * Ce qui suit la réponse neutre du formulaire. Ne dépend d'AUCUNE donnée : le rendu est le même
 * pour une adresse connue, inconnue ou refusée. Serveur.
 */
export function LienEnvoye() {
  return (
    <>
      <p className="text-fg-soft mt-3 text-[18px] leading-relaxed">{TEXTES_ACCES.envoye.phrase}</p>
      <PasDeMessage />
    </>
  );
}
