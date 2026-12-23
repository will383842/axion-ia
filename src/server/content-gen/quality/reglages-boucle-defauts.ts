/**
 * Réglages par défaut de la boucle qualité : UNE SEULE source, celle du worker de boucle
 * (`content-quality-improver-worker.ts`). Utilisée par le worker, par `policies.ts`, par les
 * actions de relecture (refus sous le seuil) et par l'écran de relecture : un défaut qui diverge
 * ferait dire à l'écran « sous le seuil » d'un article que la boucle juge suffisant, ou l'inverse.
 *
 * Fichier SANS "use server" : il exporte des constantes.
 */

export interface ReglagesBoucleQualite {
  readonly enabled: boolean;
  /** Sous cette note, l'article repasse par la boucle ; sous elle, pas d'approbation ordinaire. */
  readonly minScoreThreshold: number;
  /** La boucle s'arrête quand cette note est atteinte. */
  readonly targetScore: number;
  readonly maxAttemptsAuto: number;
  readonly monthlyBudgetCapUsd: number;
}

export const QUALITY_LOOP_DEFAUTS: ReglagesBoucleQualite = {
  enabled: true,
  minScoreThreshold: 75,
  targetScore: 85,
  maxAttemptsAuto: 2,
  monthlyBudgetCapUsd: 100,
};

/** Seuil minimum lu dans un réglage brut ; défaut partagé si absent ou invalide. */
export function seuilMinDepuisReglage(reglage: unknown): number {
  const v =
    typeof reglage === "object" && reglage !== null
      ? (reglage as Record<string, unknown>)["minScoreThreshold"]
      : undefined;
  return typeof v === "number" && Number.isFinite(v) ? v : QUALITY_LOOP_DEFAUTS.minScoreThreshold;
}

export function messageSousSeuil(score: number, seuil: number): string {
  return `La note qualité (${score}) est sous le seuil minimum de la boucle (${seuil}) : l'approbation ordinaire est refusée. Seul le bouton « Publier malgré le score » (super_admin, motif écrit) peut publier cet article.`;
}
