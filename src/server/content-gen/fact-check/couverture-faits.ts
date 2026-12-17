/**
 * Couverture de la vérification des faits (L3). Module LÉGER et pur.
 *
 * Le marqueur `factCheckClaudePasse` dit « aucune réserve » ; il ne dit pas combien d'affirmations
 * le texte portait. Les gardes de publication comparent donc le nombre RÉEL d'affirmations
 * (extraction complète, sans plafond) à ce que la vérification a couvert :
 *  - zéro affirmation : il n'y a rien à vérifier, ce n'est pas un refus (le marqueur reste exigé) ;
 *  - jusqu'au plafond de l'extracteur historique : couvert, comme avant (une ancienne preuve vaut) ;
 *  - au-delà : couvert SEULEMENT si la vérification par lots l'a écrit (`factCheckAffirmationsVerifiees`
 *    supérieur ou égal au nombre actuel). Jamais d'affirmation non vérifiée qui passe.
 */

import { extractClaimsComplet, MAX_CLAIMS_PER_ARTICLE } from "./claims-extractor";

export const CLE_AFFIRMATIONS_VERIFIEES = "factCheckAffirmationsVerifiees";

export interface CouvertureFaits {
  readonly nbAffirmations: number;
  readonly couvert: boolean;
}

export function couvertureFaits(output: unknown, texte: string): CouvertureFaits {
  const nb = extractClaimsComplet(texte).length;
  if (nb <= MAX_CLAIMS_PER_ARTICLE) return { nbAffirmations: nb, couvert: true };
  const v =
    typeof output === "object" && output !== null
      ? (output as Record<string, unknown>)[CLE_AFFIRMATIONS_VERIFIEES]
      : undefined;
  return { nbAffirmations: nb, couvert: typeof v === "number" && v >= nb };
}
