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
  readonly sentry: ResultatSentry;
}
