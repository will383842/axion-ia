/**
 * Volume et budget réglables depuis la console (écran content-gen/settings/policies).
 *
 * Module pur, SANS "use server" : l'écran et les workers lisent la même résolution, donc ce que
 * l'écran annonce est ce que les workers appliquent. Aucune migration : trois clés `ContentGenConfig`.
 * Une valeur absente, nulle ou aberrante est ignorée : rien ne change tant que rien n'est saisi.
 */
import {
  plafondGenerationEffectif,
  type PolitiquesRelecture,
} from "./quality/relecture-obligatoire";
import { plafondDepuisCapGeneration } from "./porte-qualite/plafond-securite";
import { lirePlafondPublicationEnv } from "@/server/queue/workers/plafond-publication-env";

/** Clé du budget de dépense du générateur par jour (USD). Nouvelle : prime sur l'environnement. */
export const CLE_BUDGET_JOUR_USD = "generator_daily_budget_usd";
export const CLE_PLAFOND_GENERATION = "daily_generation_cap";
export const CLE_PLAFOND_PUBLICATION = "MAX_PUBLISH_PER_DAY";

export const BUDGET_JOUR_USD_DEFAUT = 15;
export const GENERATION_JOUR_DEFAUT = 20;

/** Bornes de saisie (une valeur hors bornes est refusée, jamais corrigée en silence). */
export const BORNES = {
  generation: { min: 1, max: 1000 },
  publication: { min: 1, max: 1000 },
  budgetUsd: { min: 1, max: 1000 },
} as const;

export function nombrePositif(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
}

/** Budget du jour : base > environnement > défaut. */
export function resoudreBudgetJourUsd(
  env: Record<string, string | undefined>,
  valeurBase: unknown,
): { valeur: number; origine: "base" | "environnement" | "defaut" } {
  const base = nombrePositif(valeurBase);
  if (base !== null) return { valeur: base, origine: "base" };
  const e = Number(env["CONTENT_GEN_PLAFOND_JOUR_USD"]);
  if (Number.isFinite(e) && e > 0) return { valeur: e, origine: "environnement" };
  return { valeur: BUDGET_JOUR_USD_DEFAUT, origine: "defaut" };
}

export interface LigneApplique {
  readonly valeur: number | null;
  /** Phrase française : quelle source bride. */
  readonly brideur: string;
}

export interface EntreesPlafonds {
  readonly genereBase: unknown; // `{ maxPerDay }` ou nombre
  readonly publieBase: unknown;
  readonly budgetBase: unknown;
  readonly politiques: PolitiquesRelecture | null | undefined;
  readonly env: Record<string, string | undefined>;
}

/** Génération : valeur de la base (sinon 20), abaissée à 3 sous relecture obligatoire. */
export function appliqueGeneration(e: EntreesPlafonds): LigneApplique {
  const base = plafondDepuisCapGeneration(e.genereBase);
  const cap = base === null ? {} : { maxPerDay: base };
  const sansRelecture = plafondGenerationEffectif(cap, { publicationSansRelectureAutorisee: true });
  const valeur = plafondGenerationEffectif(cap, e.politiques);
  if (valeur < sansRelecture) {
    return {
      valeur,
      brideur: "la relecture humaine obligatoire (règle de sécurité, plus bas que votre réglage)",
    };
  }
  return {
    valeur,
    brideur: base !== null ? "votre réglage de la console" : "la valeur par défaut",
  };
}

/** Publication : la plus basse parmi environnement, console et plafond de génération. */
export function appliquePublication(e: EntreesPlafonds): LigneApplique {
  const candidats: Array<{ v: number; nom: string }> = [];
  const env = lirePlafondPublicationEnv(e.env["MAX_PUBLISH_PER_DAY"]);
  if (env !== null) candidats.push({ v: env, nom: "la variable d'environnement du serveur" });
  const base = nombrePositif(e.publieBase);
  if (base !== null) candidats.push({ v: Math.floor(base), nom: "votre réglage de la console" });
  const gen = plafondDepuisCapGeneration(e.genereBase);
  if (gen !== null) candidats.push({ v: gen, nom: "le plafond d'articles générés par jour" });
  if (candidats.length === 0) {
    return {
      valeur: null,
      brideur: "la montée en charge automatique (selon le nombre d'articles publiés)",
    };
  }
  const meilleur = candidats.reduce((a, b) => (b.v < a.v ? b : a));
  return { valeur: meilleur.v, brideur: meilleur.nom };
}

export function appliqueBudget(e: EntreesPlafonds): LigneApplique {
  const r = resoudreBudgetJourUsd(e.env, e.budgetBase);
  const brideur =
    r.origine === "base"
      ? "votre réglage de la console"
      : r.origine === "environnement"
        ? "la variable d'environnement du serveur"
        : "la valeur par défaut";
  return { valeur: r.valeur, brideur };
}
