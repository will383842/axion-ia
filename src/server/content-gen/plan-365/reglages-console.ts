/**
 * Plan 2027 piloté depuis la console — réglages et bornes (module PUR : aucun Prisma, BullMQ, Next).
 *
 * UNE SEULE SOURCE pour les bornes : l'écran, l'action serveur et le tick du plan importent ces
 * constantes. Le plafond de 20 sujets par jour est imposé par le CODE (`PLAN_PAR_JOUR.max`) : ni la
 * console, ni la base, ni l'environnement ne peuvent le dépasser (`parJourEffectif` le recoupe à
 * la lecture, même si la ligne stockée a été modifiée à la main).
 *
 * Stockage : table `ContentGenConfig` existante (clé `CLE_PLAN_2027_REGLAGES`), aucune migration.
 * Éteint par défaut : ligne absente, illisible ou sans `allume === true` = plan éteint.
 * La variable d'environnement `CONTENT_PLAN_365` reste un COUPE-CIRCUIT : sans elle, le plan reste
 * éteint même si la console dit « allumé » (`etatPlan` le distingue pour l'écran).
 */

import { BORNES } from "../plafonds-console";

export const CLE_PLAN_2027_REGLAGES = "plan_2027_reglages";
/** Le seul article de test autorisé (premier titre de la liste prioritaire 2027). */
export const ID_ARTICLE_TEST_2027 = "C492";
export { estEssaiPlan2027, MARQUEUR_ESSAI_PLAN_2027 } from "./marqueur-essai";
export const CREE_PAR_ESSAI_PLAN_2027 = "plan-2027-essai";
/**
 * Clé d'idempotence de l'article test : DISTINCTE de celle du plan (`plan365:v1:<id>`). Le décompte
 * des places du jour du plan lit ce préfixe-là : l'essai n'y est jamais compté.
 */
export const PREFIXE_CLE_ESSAI_PLAN_2027 = "plan365-essai:v1:";
export function cleIdempotenceEssaiPlan2027(id: string): string {
  return `${PREFIXE_CLE_ESSAI_PLAN_2027}${id}`;
}
/** Plafond de la voie API réglable depuis la console : de 0 (voie fermée) à 20, comme le plan. */
export const CONTENUS_API_PAR_JOUR_BORNES = { min: 0, max: 20, defaut: 2 } as const;
/** Nombre d'entrées conservées dans le journal des changements. */
export const JOURNAL_PLAN_2027_MAX = 30;

/** Sujets par jour : défaut 5, de 1 à 20. 20 est un plafond du CODE, jamais un réglage. */
export const PLAN_PAR_JOUR = { min: 1, max: 20, defaut: 5 } as const;
/** Plafond général de génération (`daily_generation_cap`) et budget par jour : bornes de la console existante. */
export const BORNES_PLAFOND_GENERAL = BORNES.generation;
export const BORNES_BUDGET_JOUR_USD = BORNES.budgetUsd;

export interface EntreeJournalPlan2027 {
  readonly quand: string; // ISO 8601
  readonly qui: string;
  readonly action: "allume" | "eteint" | "par_jour" | "plafond_general" | "budget_jour" | "chaine";
  readonly detail: string;
}

export interface ReglagesPlan2027 {
  readonly allume: boolean;
  /** `null` = jamais réglé : la cadence de l'environnement, sinon 5. */
  readonly parJour: number | null;
  readonly journal: ReadonlyArray<EntreeJournalPlan2027>;
}

export const REGLAGES_PLAN_2027_DEFAUT: ReglagesPlan2027 = {
  allume: false,
  parJour: null,
  journal: [],
};

function objet(v: unknown): Record<string, unknown> | null {
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

/** Lecture tolérante : tout ce qui n'est pas exactement `true` laisse le plan éteint. */
export function lireReglagesPlan2027(valeur: unknown): ReglagesPlan2027 {
  const o = objet(valeur);
  if (!o) return REGLAGES_PLAN_2027_DEFAUT;
  const pj = o["parJour"];
  const parJour =
    typeof pj === "number" &&
    Number.isInteger(pj) &&
    pj >= PLAN_PAR_JOUR.min &&
    pj <= PLAN_PAR_JOUR.max
      ? pj
      : null;
  const journal = Array.isArray(o["journal"])
    ? o["journal"].flatMap((e): EntreeJournalPlan2027[] => {
        const x = objet(e);
        if (!x) return [];
        const { quand, qui, action, detail } = x;
        if (
          typeof quand === "string" &&
          typeof qui === "string" &&
          typeof detail === "string" &&
          (action === "allume" ||
            action === "eteint" ||
            action === "par_jour" ||
            action === "plafond_general" ||
            action === "budget_jour" ||
            action === "chaine")
        ) {
          return [{ quand, qui, action, detail }];
        }
        return [];
      })
    : [];
  return { allume: o["allume"] === true, parJour, journal };
}

/** Ajoute une entrée au journal (les plus récentes d'abord, bornées). */
export function ajouterAuJournal(
  journal: ReadonlyArray<EntreeJournalPlan2027>,
  entree: EntreeJournalPlan2027,
): ReadonlyArray<EntreeJournalPlan2027> {
  return [entree, ...journal].slice(0, JOURNAL_PLAN_2027_MAX);
}

export type EtatPlan2027 =
  | { readonly allume: true }
  | {
      readonly allume: false;
      readonly raison: "console_eteinte" | "coupe_circuit_env" | "serveur_inconnu";
      /** Phrase pour l'écran : ce qui retient le plan. */
      readonly message: string;
    };

/**
 * Le plan tourne SEULEMENT si la console l'a allumé ET le coupe-circuit d'environnement est armé.
 * Le coupe-circuit passe en premier : c'est lui que l'écran doit montrer quand les deux manquent.
 */
export function etatPlan2027(e: {
  readonly coupeCircuitEnvAllume: boolean;
  readonly reglages: ReglagesPlan2027;
  /** true : l'instantané des drapeaux du worker est absent ou trop vieux. Jamais présenté comme « éteint ». */
  readonly serveurInconnu?: boolean;
}): EtatPlan2027 {
  if (e.serveurInconnu === true) {
    return {
      allume: false,
      raison: "serveur_inconnu",
      message:
        "ÉTAT DU SERVEUR INCONNU : le worker n'a pas écrit ses drapeaux récemment. Le plan n'est pas forcément éteint ; l'écran ne peut pas le dire.",
    };
  }
  if (!e.coupeCircuitEnvAllume) {
    return {
      allume: false,
      raison: "coupe_circuit_env",
      message: e.reglages.allume
        ? "ÉTEINT PAR LE SERVEUR : l'interrupteur de la console est sur « allumé », mais la variable d'environnement CONTENT_PLAN_365 n'est pas à « true ». Tant qu'elle ne l'est pas, rien ne part."
        : "Éteint : la variable d'environnement CONTENT_PLAN_365 n'est pas à « true » (coupe-circuit du serveur) et l'interrupteur de la console est éteint.",
    };
  }
  if (!e.reglages.allume) {
    return {
      allume: false,
      raison: "console_eteinte",
      message: "Éteint : l'interrupteur de la console est éteint (état par défaut).",
    };
  }
  return { allume: true };
}

/**
 * Sujets par jour réellement appliqués : réglage de la console, sinon cadence de l'environnement
 * (`parJourEnv`), sinon 5 ; toujours recoupé à 20 par le code. Un nombre non entier ou < 1 vaut 1.
 */
export function parJourEffectif(reglages: ReglagesPlan2027, parJourEnv: number): number {
  const brut = reglages.parJour ?? parJourEnv;
  const n = Number.isFinite(brut) ? Math.floor(brut) : PLAN_PAR_JOUR.defaut;
  return Math.min(PLAN_PAR_JOUR.max, Math.max(PLAN_PAR_JOUR.min, n));
}

export type ValidationNombre =
  { readonly ok: true; readonly valeur: number } | { readonly ok: false; readonly message: string };

function enNombre(brut: unknown): number {
  if (typeof brut === "number") return brut;
  if (typeof brut === "string" && /^\s*\d+([.,]\d+)?\s*$/.test(brut)) {
    return Number(brut.trim().replace(",", "."));
  }
  return Number.NaN;
}

/** Entier de `min` à `max` ; toute autre valeur est REFUSÉE avec un message (jamais ramenée au défaut). */
export function validerEntier(
  brut: unknown,
  libelle: string,
  b: { readonly min: number; readonly max: number },
): ValidationNombre {
  const n = enNombre(brut);
  if (!Number.isInteger(n) || n < b.min || n > b.max) {
    return {
      ok: false,
      message: `${libelle} : saisissez un nombre entier de ${b.min} à ${b.max}. Rien n'a été enregistré.`,
    };
  }
  return { ok: true, valeur: n };
}

/** Montant en dollars de `min` à `max`, deux décimales au plus. */
export function validerMontantUsd(
  brut: unknown,
  libelle: string,
  b: { readonly min: number; readonly max: number },
): ValidationNombre {
  const n = enNombre(brut);
  if (
    !Number.isFinite(n) ||
    n < b.min ||
    n > b.max ||
    Math.abs(n * 100 - Math.round(n * 100)) > 1e-9
  ) {
    return {
      ok: false,
      message: `${libelle} : saisissez un montant de ${b.min} à ${b.max} $ (deux décimales au plus). Rien n'a été enregistré.`,
    };
  }
  return { ok: true, valeur: n };
}

/** Statuts d'un essai qu'on peut relancer : il n'a rien produit à relire. */
export const STATUTS_ESSAI_RELANCABLES = ["cancelled", "failed"] as const;

/** Statuts d'un job de test « en cours » : refus d'en lancer un second. */
export const STATUTS_ESSAI_EN_COURS = [
  "queued",
  "running",
  "generating_text",
  "generating_image",
  "running_qa",
  "quality_improving",
  "approved",
  "publishing",
] as const;
