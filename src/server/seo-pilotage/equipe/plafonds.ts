/**
 * Plafonds de dépense de l'équipe d'agents SEO (L6, décision L-1 du plan L). Montants en DOLLARS.
 * Les quatre plafonds viennent de `lecture-unique/plafonds-equipe.ts` : une seule valeur par plafond
 * (passage et mois : miroir TESTÉ de `.github/workflows/seo-equipe-api.yml` ; jour et semaine y
 * entrent avec L7).
 */
import {
  PLAFOND_JOUR_EQUIPE_USD,
  PLAFOND_MENSUEL_EQUIPE_USD,
  PLAFOND_PASSAGE_EQUIPE_USD,
  PLAFOND_SEMAINE_EQUIPE_USD,
} from "../lecture-unique/plafonds-equipe";

export const PLAFONDS_EQUIPE = {
  passage: PLAFOND_PASSAGE_EQUIPE_USD, // 30 $
  jour: PLAFOND_JOUR_EQUIPE_USD, // 30 $
  semaine: PLAFOND_SEMAINE_EQUIPE_USD, // 35 $
  mois: PLAFOND_MENSUEL_EQUIPE_USD, // 80 $
} as const;
export type PlafondsEquipe = { readonly [K in keyof typeof PLAFONDS_EQUIPE]: number };

/** Marge d'un tour qui déborde : le CLI reçoit `--max-budget-usd = accordé − MARGE_TOUR_USD`. */
export const MARGE_TOUR_USD = 3;
/** Sous ce montant accordé, un passage utile ne tient pas : refus. */
export const MINIMUM_UTILE_USD = 2 * MARGE_TOUR_USD;

/** Codes en texte (aucune énumération Postgres). */
export const MODES_DEPENSE = ["routine", "secours", "essai"] as const;
export const COMPTES_DEPENSE = ["A", "B", "C", "forfait"] as const;
export type ModeDepense = (typeof MODES_DEPENSE)[number];
export type CompteDepense = (typeof COMPTES_DEPENSE)[number];
