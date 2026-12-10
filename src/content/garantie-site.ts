// Garantie affichée sur les pages écrites à la main (accueil, Journée IA, Tarifs) : règle R3.
//
// Le multiple et le seuil viennent des MÊMES constantes que `GARANTIE_PHRASE` (W Q3) : aucun
// montant n'est écrit en dur ici. Les contenus automatiques (llms, générateurs, fiches)
// continuent d'utiliser `GARANTIE_PHRASE` + `CONDITION_GARANTIE`, sans montant.

import { MULTIPLE_GARANTIE, seuilGarantieEur } from "@/content/journee-ia-commun";
import { formatAmount } from "@/content/pricing";

/** Phrase de garantie des pages écrites à la main, avec le montant calculé. */
export function garantieSitePhrase(): string {
  return `Garantie écrite : au moins ${formatAmount(seuilGarantieEur())} de gains identifiés dans votre rapport (soit ${MULTIPLE_GARANTIE} fois le prix HT de la journée), ou vous êtes remboursé.`;
}

export const GARANTIE_SOUS_CONDITIONS = "Sous conditions";

/** Lien vers l'article des CGV (47.10). La page CGV ne rend pas d'ancre d'article : pas de fragment. */
export const LIEN_CGV_GARANTIE = {
  href: "/conditions-generales",
  libelle: "conditions générales, article 47.10",
} as const;
