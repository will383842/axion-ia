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
  readonly sentry: ResultatSentry;
}
