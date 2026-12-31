/** Types communs du lot 31 (sources du site : Plausible, Sentry, IndexNow). Des nombres et des chemins seulement. */

export type Indisponible = { readonly statut: "indisponible"; readonly raison: string };

export type OrigineVisite = "google" | "bing" | "ia";

export interface LignePagePlausible {
  /** Chemin seul : jamais d'URL complète, de requête ni de fragment. */
  readonly page: string;
  readonly google: number;
  readonly bing: number;
  readonly ia: number;
  /** Visites venues de chaque IA (clé = identifiant de l'IA). */
  readonly parIA: Readonly<Record<string, number>>;
  /** `null` : aucun objectif configuré (jamais 0). */
  readonly conversions: number | null;
}

export type ResultatPlausible =
  { readonly statut: "ok"; readonly pages: readonly LignePagePlausible[] } | Indisponible;

/** Une page d'ARRIVÉE sur 28 jours (C7b) : visites par canal, et visiteurs passés vers /fr/appel. */
export interface LignePageArrivee {
  /** Chemin seul : jamais d'URL complète, de requête ni de fragment. */
  readonly page: string;
  readonly google: number;
  readonly bing: number;
  readonly ia: number;
  /** Accès direct (aucune source ni référent). */
  readonly direct: number;
  /** Tout le reste (réseaux, sites tiers, e-mail…). */
  readonly autres: number;
  readonly total: number;
  /** Visiteurs de cette page d'arrivée passés par /fr/appel ; `null` : requête indisponible (jamais 0). */
  readonly versAppel: number | null;
}

export type ResultatPagesArrivee =
  | {
      readonly statut: "ok";
      readonly pages: readonly LignePageArrivee[];
      /**
       * Vrai si la liste est incomplète : Plausible a rendu autant de lignes que la limite demandée,
       * ou plus de pages distinctes que celles conservées. Absent d'un ancien instantané (= inconnu).
       */
      readonly tronque?: boolean;
    }
  | Indisponible;

/**
 * G1 — conversions par page d'ARRIVÉE × objectif × canal, sur 28 jours. `conversions` = visiteurs
 * distincts ayant atteint l'objectif pendant leur visite (Plausible, métrique `visitors`).
 */
export interface LigneObjectifArrivee {
  /** Chemin seul : jamais d'URL complète, de requête ni de fragment. */
  readonly page: string;
  /** Nom exact de l'objectif dans Plausible (liste `PLAUSIBLE_GOALS`). */
  readonly objectif: string;
  readonly google: number;
  readonly bing: number;
  readonly ia: number;
  readonly direct: number;
  readonly autres: number;
  readonly conversions: number;
}

/** Conversions d'un objectif un jour donné (AAAA-MM-JJ). */
export interface JourObjectif {
  readonly jour: string;
  readonly objectif: string;
  readonly conversions: number;
}

export type ResultatObjectifs =
  | {
      readonly statut: "ok";
      /** Les objectifs demandés, dans l'ordre de la configuration. */
      readonly objectifs: readonly string[];
      readonly lignes: readonly LigneObjectifArrivee[];
      /** Série par jour ; `null` : sa requête n'a pas répondu (jamais 0). */
      readonly jours: readonly JourObjectif[] | null;
      /** Vrai si la liste est incomplète (limite de lignes atteinte ou pages en surnombre). */
      readonly tronque: boolean;
    }
  | (Indisponible & {
      /** Code fermé de l'échec (`cause-lecture.ts`). */
      readonly detail?: string;
    });

export interface LigneErreursPage {
  readonly chemin: string;
  readonly serveur: number;
  readonly client: number;
}

export type ResultatSentry =
  | {
      readonly statut: "ok";
      readonly pages: readonly LigneErreursPage[];
      /** Chemins indexés avec des erreurs répétées (>= SEUIL_ERREURS_REPETEES). */
      readonly alertes: readonly string[];
    }
  | Indisponible;

export interface InstantaneSourcesSite {
  readonly calculeLe: string;
  readonly plausible: ResultatPlausible;
  /** C7b — pages d'arrivée sur 28 jours. Absent des instantanés antérieurs : voir `pagesArriveeDeLInstantane`. */
  readonly pagesArrivee28j: ResultatPagesArrivee;
  /** G1 — conversions par page d'arrivée × objectif. Absent si l'interrupteur est éteint ou d'un ancien instantané. */
  readonly objectifs28j?: ResultatObjectifs;
  readonly sentry: ResultatSentry;
}
