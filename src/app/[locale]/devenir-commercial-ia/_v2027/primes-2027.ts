/**
 * Les primes d'apporteur affichées sur la landing v2027 : UNE source, tirée du plan des challenges
 * (`challenges-2027/10-PLAN-CHALLENGES-2027.md` v3.5 sur la branche main du dépôt des plans, § 3.2 et 3.3 ; la copie de refonte-2027 est périmée).
 *
 * Règles que cette page ne contredit jamais :
 * - aucune prime sans Journée IA apportée par l'apporteur ET payée par l'entreprise ;
 * - un palier est un TOTAL : le plus haut palier atteint paie son montant, rien ne s'additionne ;
 * - les paliers du mois sont les mêmes les douze mois ;
 * - aucune prime pour un recrutement, aucun « parrainage » (la cooptation n'est pas affichée ici).
 *
 * Décembre 2026 garde ses montants annoncés (150 / 700 / 2 000) : il n'est pas affiché ici.
 * ⚠️ Le code de calcul des primes vit en base et dans `src/features/apporteurs-reseau/**` (zone interdite à cette
 * page) : ces montants ne le pilotent pas, ils ne servent qu'à l'AFFICHAGE. S'ils changent, le plan change d'abord.
 */

/** 150 € HT par Journée comptée, jusqu'à 4 Journées : 600 € au plus par entrant. */
export const PREMIERS_PAS = { journees: 4, jours: 120, parJourneeEur: 150, maxEur: 600 } as const;

export const PALIERS_DU_MOIS = [
  { journees: 2, montantEur: 150 },
  { journees: 6, montantEur: 600 },
  { journees: 10, montantEur: 2000 },
] as const;

/** Le plus haut palier du mois (affiché en grand). */
export const PALIER_MAX = PALIERS_DU_MOIS[PALIERS_DU_MOIS.length - 1]!;
