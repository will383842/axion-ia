/**
 * Valeurs d'EXEMPLE d'un challenge d'apporteur. Elles ne sont PLUS affichées sur la page publique
 * `/fr/apporteur-affaires` : les primes et les challenges changent chaque mois, la page ne cite
 * donc ni montant ni palier.
 *
 * Seul usage restant : semer un challenge d'exemple pour les captures de l'espace apporteur
 * (`tests/e2e/apporteurs-ui/outillage/captures-landing.ts`).
 *
 * ⛔ Ne pas rebrancher ce fichier sur une page publique : le test
 * `tests/e2e/flows/tunnel-apporteur-bout-en-bout.spec.ts` refuse tout montant de prime sur la page.
 *
 * Ces valeurs ne pilotent aucun calcul : les primes réelles vivent en base et dans
 * `src/features/apporteurs-reseau/**`.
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
