// Module pur, sans import : le stratège le lit sans charger le collecteur, que des tests simulent en entier.

/** Seuls ces domaines peuvent porter un « texte de référence » exempté de la règle des 3 ans. */
export const DOMAINES_TEXTE_REFERENCE = [
  "legifrance.gouv.fr",
  "eur-lex.europa.eu",
  "journal-officiel.gouv.fr",
  "service-public.fr",
  // Adresse de service-public.fr depuis le 1er octobre 2025 (l'ancienne redirige vers celle-ci).
  "service-public.gouv.fr",
];

/**
 * Hôte qui compte comme UNE source : service-public.fr, sa nouvelle adresse et leurs sous-domaines sont
 * un seul et même site. Tout autre hôte est rendu tel quel.
 */
export function hoteDeSource(hote: string): string {
  return /(?:^|\.)service-public\.(?:gouv\.)?fr$/.test(hote) ? "service-public.fr" : hote;
}
