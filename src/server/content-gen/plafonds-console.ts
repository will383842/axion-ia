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
import {
  calculerPlafondSecurite,
  plafondDepuisCapGeneration,
  reglagePlafondDepuisConfig,
} from "./porte-qualite/plafond-securite";
import {
  lirePlafondPublicationEnv,
  plafondPublicationFixe,
} from "@/server/queue/workers/plafond-publication-env";

/**
 * Drapeau du point final de la porte qualité (`DRAPEAU_POINT_FINAL` de `porte-qualite/point-final`,
 * recopié pour ne pas charger tout le module ; l'égalité est verrouillée par un test).
 */
export const DRAPEAU_PORTE_QUALITE = "CONTENT_PORTE_QUALITE";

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
  /** Réglage brut de la porte qualité (`porte_plafond_securite`), lu seulement si la porte est active. */
  readonly porteBase?: unknown;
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

/**
 * Publication : ce que le worker de publication applique vraiment.
 * 1. Plafond fixe = la plus basse entre l'environnement et la console (sinon rampe automatique).
 * 2. Si la porte qualité est active, son plafond de sécurité (min de la porte, de la relecture,
 *    du coût, de l'environnement, de la console et du plafond de génération) bride en plus.
 * Le plafond de génération ne bride la publication QUE par la porte : sans porte, on ne l'annonce pas.
 */
export function appliquePublication(e: EntreesPlafonds): LigneApplique {
  const envCap = lirePlafondPublicationEnv(e.env["MAX_PUBLISH_PER_DAY"]);
  const base = nombrePositif(e.publieBase);
  const fixe = plafondPublicationFixe(envCap, e.publieBase);
  let meilleur: { v: number; nom: string } | null =
    fixe === null
      ? null
      : {
          v: fixe,
          nom:
            base !== null && Math.floor(base) === fixe
              ? "votre réglage de la console"
              : "la variable d'environnement du serveur",
        };
  if (e.env[DRAPEAU_PORTE_QUALITE] === "true") {
    const gen = plafondDepuisCapGeneration(e.genereBase);
    const detail = calculerPlafondSecurite(reglagePlafondDepuisConfig(e.porteBase ?? null), [
      envCap,
      base,
      gen,
    ]);
    if (meilleur === null || detail.plafond < meilleur.v) {
      const nom =
        detail.limitant === "porte"
          ? "le plafond de sécurité de la porte qualité"
          : detail.limitant === "relecture"
            ? "la capacité de relecture de la porte qualité"
            : detail.limitant === "cout"
              ? "le budget par contenu de la porte qualité"
              : // « existant » plus bas que le plafond fixe : seul le plafond de génération le peut.
                "le plafond d'articles générés par jour";
      meilleur = { v: detail.plafond, nom };
    }
  }
  if (meilleur === null) {
    return {
      valeur: null,
      brideur: "la montée en charge automatique (selon le nombre d'articles publiés)",
    };
  }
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
