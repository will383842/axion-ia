import type { SourceTrafic } from "./sources";

/** Comptes agrégés d'une source sur une semaine. Aucun chemin, aucune requête, aucune personne. */
export interface LigneSource {
  readonly source: SourceTrafic;
  readonly visites: number;
  /** Visiteurs ayant atteint un objectif de réservation ; `null` : requête indisponible (jamais 0). */
  readonly reservations: number | null;
  /** Idem, objectif de formulaire. */
  readonly formulaires: number | null;
}

export interface SemaineSources {
  /** Premier jour de la fenêtre (AAAA-MM-JJ). */
  readonly debut: string;
  readonly fin: string;
  readonly lignes: readonly LigneSource[];
}

export type ResultatSourcesTrafic =
  | {
      readonly statut: "ok";
      readonly courante: SemaineSources;
      /** `null` : la semaine précédente n'a pas répondu — aucune alerte de variation. */
      readonly precedente: SemaineSources | null;
    }
  | { readonly statut: "indisponible"; readonly raison: string };
