/**
 * Plafonds de dépense de l'équipe d'agents SEO (L6, décision L-1 du plan L). Montants en DOLLARS.
 * Dépôt public : AUCUN plafond ici (seules la marge d'un tour et le minimum utile, ci-dessous, sont écrits : ce ne sont pas des plafonds). Les quatre plafonds viennent des variables d'environnement lues
 * par `lecture-unique/plafonds-equipe.ts` (SEO_EQUIPE_PLAFOND_PASSAGE_USD, _JOUR_, _SEMAINE_,
 * _MENSUEL_USD), la même source que l'affichage de la console.
 */
import { lirePlafondsEquipe, type EnvPlafondsEquipe } from "../lecture-unique/plafonds-equipe";

export interface PlafondsEquipe {
  readonly passage: number;
  readonly jour: number;
  readonly semaine: number;
  readonly mois: number;
}

/**
 * Les quatre plafonds, ou `null` si UN SEUL manque ou est invalide : la réservation refuse alors toute
 * dépense (`plafonds_absents`). Jamais de valeur par défaut, jamais de plafond « infini ».
 */
export function plafondsEquipe(env?: EnvPlafondsEquipe): PlafondsEquipe | null {
  const p = env === undefined ? lirePlafondsEquipe() : lirePlafondsEquipe(env);
  if (p.passage === null || p.jour === null || p.semaine === null || p.mensuel === null)
    return null;
  return { passage: p.passage, jour: p.jour, semaine: p.semaine, mois: p.mensuel };
}

/** Marge d'un tour qui déborde : le CLI reçoit `--max-budget-usd = accordé − MARGE_TOUR_USD`. */
export const MARGE_TOUR_USD = 3;
/** Sous ce montant accordé, un passage utile ne tient pas : refus. */
export const MINIMUM_UTILE_USD = 2 * MARGE_TOUR_USD;

/** Codes en texte (aucune énumération Postgres). */
export const MODES_DEPENSE = ["routine", "secours", "essai"] as const;
export const COMPTES_DEPENSE = ["A", "B", "C", "forfait"] as const;
export type ModeDepense = (typeof MODES_DEPENSE)[number];
export type CompteDepense = (typeof COMPTES_DEPENSE)[number];
