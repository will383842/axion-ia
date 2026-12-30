/**
 * Budget d'UN article atteint : il attend, il n'est jamais annulé. Règles pures (aucune entrée-sortie).
 *
 * L'état choisi n'exige aucune migration : `needs_review` + motif préfixé. Ce statut n'est repris par
 * aucun balayage ; seule l'action « Continuer cet article » le relance, avec une rallonge inscrite
 * dans `inputPayload.rallongeBudgetUsd` (et ajoutée à `plafondJobUsd` quand le job en porte un).
 */
import { DETAIL_SANS_TEXTE, PREFIXE_ATTENTE_BUDGET } from "./budget-article-motif";
import { PLAFOND_COUT_ARTICLE_USD } from "../equipe/charge-de-liens";
import { plafondJobUsd, reprendreBrouillon } from "./reprise-et-budget";

export { PREFIXE_ATTENTE_BUDGET };
export const RALLONGE_BUDGET_USD = 3;
export const MOTIF_RALLONGE_EN_COURS = "Rallonge accordée : relance en cours";
/** Au-delà, une prise jamais mise en file (serveur arrêté entre les deux) peut être reprise. */
const DELAI_RELANCE_ABANDONNEE_MS = 2 * 60_000;
export function relanceAbandonnee(job: {
  readonly status: string;
  readonly errorMessage: string | null;
  readonly updatedAt?: Date | null;
}): boolean {
  return (
    job.status === "needs_review" &&
    job.errorMessage === MOTIF_RALLONGE_EN_COURS &&
    !!job.updatedAt &&
    Date.now() - job.updatedAt.getTime() > DELAI_RELANCE_ABANDONNEE_MS
  );
}

/** Total que l'article pourra avoir dépensé après le clic ; une reprise n'ajoute aucune rallonge. */
export function totalAutoriseUsd(charge: unknown, reprise: boolean): number {
  const c = (typeof charge === "object" && charge !== null ? charge : {}) as Record<
    string,
    unknown
  >;
  const plafond = typeof c["plafondJobUsd"] === "number" ? c["plafondJobUsd"] : 0;
  // Un plafond posé sur le job borne toutes ses réservations : rien ne peut être dépensé au-delà.
  const actuel =
    plafond > 0
      ? plafond
      : plafondJobUsd(process.env, PLAFOND_COUT_ARTICLE_USD) + rallongeBudgetUsd(c);
  return actuel + (reprise ? 0 : RALLONGE_BUDGET_USD);
}

/** Total des rallonges accordées au job ; 0 si absent ou illisible. */
export function rallongeBudgetUsd(charge: unknown): number {
  if (typeof charge !== "object" || charge === null) return 0;
  const v = (charge as Record<string, unknown>)["rallongeBudgetUsd"];
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;
}

export function chargeAvecRallonge(charge: unknown): Record<string, unknown> {
  const base =
    typeof charge === "object" && charge !== null && !Array.isArray(charge)
      ? (charge as Record<string, unknown>)
      : {};
  const plafond = base["plafondJobUsd"];
  return {
    ...base,
    rallongeBudgetUsd: rallongeBudgetUsd(base) + RALLONGE_BUDGET_USD,
    ...(typeof plafond === "number" ? { plafondJobUsd: plafond + RALLONGE_BUDGET_USD } : {}),
  };
}

export function motifAttenteBudget(avecTexte: boolean, detail: string): string {
  const suite = avecTexte ? "Le texte est gardé en relecture." : DETAIL_SANS_TEXTE;
  return `${PREFIXE_ATTENTE_BUDGET}. ${suite} (${detail})`.slice(0, 1000);
}

export function estAttenteBudget(message: string | null | undefined): boolean {
  return message?.startsWith(PREFIXE_ATTENTE_BUDGET) === true;
}

/** Erreur du worker qui vient du plafond de CET article (jamais du jour ni du mois). */
export function estErreurBudgetArticle(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  // Lues par leur nom : ne pas importer l'équipe ni le registre pour si peu.
  if (err.name === "ErreurEquipeTransitoire") {
    return estErreurBudgetArticle((err as { origine?: unknown }).origine);
  }
  if (err.name === "BudgetJobEpuiseError" || err.name === "PlafondJobAtteint") return true;
  if (err.name === "BlogClaudeRefusError") {
    return (err as { code?: unknown }).code === "plafond_job";
  }
  return err.message.startsWith("Plafond de coût du job atteint");
}

/**
 * Abandon de la chaîne dû à l'ARGENT : le code `plafond_atteint` couvre aussi le nombre de
 * réécritures, qu'une rallonge ne change pas.
 */
export function estAbandonBudgetChaine(code: string, raison: string): boolean {
  return (
    code === "plafond_atteint" &&
    /plafond (de \S+ \$ par contenu|du job|du rôle|atteint ou dépassable)/i.test(raison)
  );
}

export function aUnTexte(sortie: unknown): boolean {
  if (typeof sortie !== "object" || sortie === null) return false;
  const corps = (sortie as { bodyHtml?: unknown }).bodyHtml;
  return typeof corps === "string" && corps.trim() !== "";
}

/**
 * « Continuer » n'est proposé que si la relance n'écraserait aucun texte : pas de texte, brouillon
 * repris tel quel, ou correction demandée.
 */
export function peutContinuerArticle(job: {
  readonly status: string;
  readonly errorMessage: string | null;
  readonly outputJsonRaw?: unknown;
  readonly updatedAt?: Date | null;
}): boolean {
  if (job.status !== "needs_review") return false;
  if (!estAttenteBudget(job.errorMessage) && !relanceAbandonnee(job)) return false;
  if (!aUnTexte(job.outputJsonRaw)) return true;
  const sortie = job.outputJsonRaw as Record<string, unknown>;
  return (
    typeof sortie["judgeIssues"] === "string" || reprendreBrouillon(sortie, undefined) !== null
  );
}
