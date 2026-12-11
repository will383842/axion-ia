/**
 * Porte qualité, veille après publication (Q16) : interrupteur.
 *
 * Q16 ne crée pas de drapeau propre : la veille (suivi J+28/J+90, élagage à
 * 90 jours, maillage entrant à J+7) est du même chantier que la porte et suit
 * l'interrupteur prévu par le plan, `CONTENT_PORTE_QUALITE` (Q10). ÉTEINT par
 * défaut : seul `"true"` exact l'allume. Éteinte, la tâche sort AVANT toute
 * lecture et ne change rien.
 */

export const DRAPEAU_SUIVI_PORTE = "CONTENT_PORTE_QUALITE";

export function suiviApresPublicationActif(
  env: Readonly<Record<string, string | undefined>>,
): boolean {
  return env[DRAPEAU_SUIVI_PORTE] === "true";
}
