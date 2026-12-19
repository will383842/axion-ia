/**
 * Content Generator — reprise après génération payée, budget cumulé par job, erreurs OpenAI
 * non relançables, coupe-circuit sans épuisement des tentatives (audit « complétude » :
 * constats 2, 4, 5 et 7). Fonctions pures ou à port injecté : testables sans Redis ni base.
 *
 * Aucune forme de tâche BullMQ ni aucune migration : le brouillon est écrit dans
 * `ContentGenJob.outputJsonRaw` (colonne JSON existante), sous un marqueur.
 */
import { UnrecoverableError } from "bullmq";
import type { PrismaClient } from "../../../../prisma/generated/client";
import { ProviderError } from "@/server/content-gen/providers/IProvider";
import type { GeneratorOutput } from "@/server/content-gen/generators/types";

export { MARQUEUR_GENERATION_TERMINEE } from "./effacer-brouillon";
import { MARQUEUR_GENERATION_TERMINEE } from "./effacer-brouillon";

/** Clé du contexte de génération (mot-clé, intention, gabarit) rangé dans le brouillon. */
export const CLE_CONTEXTE_GENERATION = "contexteGeneration";

/** Ce que la sélection a décidé AVANT de payer : la reprise le réutilise sans resélectionner. */
export interface ContexteGeneration {
  readonly resolvedKeyword?: string;
  readonly targetSearchIntent?: string;
  readonly templateId?: string;
}

/** Statuts dans lesquels l'écriture du brouillon est permise (jamais sur un job déjà clos). */
export const STATUTS_ECRITURE_BROUILLON = [
  "running",
  "generating_text",
  "generating_image",
  "running_qa",
] as const;

/** Écrit dans `outputJsonRaw` juste après la génération (JSON pur). */
export function brouillonDepuisSortie(
  output: GeneratorOutput,
  contexte?: ContexteGeneration,
): Record<string, unknown> {
  const ctx: Record<string, string> = {};
  if (contexte?.resolvedKeyword) ctx["resolvedKeyword"] = contexte.resolvedKeyword;
  if (contexte?.targetSearchIntent) ctx["targetSearchIntent"] = contexte.targetSearchIntent;
  if (contexte?.templateId) ctx["templateId"] = contexte.templateId;
  return {
    ...(JSON.parse(JSON.stringify(output)) as Record<string, unknown>),
    [MARQUEUR_GENERATION_TERMINEE]: true,
    ...(Object.keys(ctx).length > 0 ? { [CLE_CONTEXTE_GENERATION]: ctx } : {}),
  };
}

/** Contexte rangé dans un brouillon (à n'appeler que si `reprendreBrouillon` a rendu une sortie). */
export function contexteDuBrouillon(
  prev: Record<string, unknown> | null | undefined,
): ContexteGeneration {
  const c = prev?.[CLE_CONTEXTE_GENERATION];
  if (typeof c !== "object" || c === null) return {};
  const r = c as Record<string, unknown>;
  const str = (k: string): string | undefined =>
    typeof r[k] === "string" && r[k] ? (r[k] as string) : undefined;
  const resolvedKeyword = str("resolvedKeyword");
  const targetSearchIntent = str("targetSearchIntent");
  const templateId = str("templateId");
  return {
    ...(resolvedKeyword ? { resolvedKeyword } : {}),
    ...(targetSearchIntent ? { targetSearchIntent } : {}),
    ...(templateId ? { templateId } : {}),
  };
}

type PortBrouillon = Pick<PrismaClient, "contentGenJob">;

/**
 * Sauvegarde la sortie payée. `updateMany` borné aux statuts « en cours » : un job déjà clos
 * (délai dépassé, annulé, publié) n'est jamais écrasé. Au mieux : ne lève jamais.
 * À appeler APRÈS `leverSiDelaiDepasse`.
 */
export async function sauvegarderBrouillon(
  db: PortBrouillon,
  jobId: string,
  output: GeneratorOutput,
  contexte: ContexteGeneration,
  /** Jeton d'exécution (`startedAt`) : un job relancé depuis n'est pas écrasé par l'ancienne exécution. */
  jeton?: Date | null,
): Promise<boolean> {
  try {
    const r = await db.contentGenJob.updateMany({
      where: {
        id: jobId,
        status: { in: [...STATUTS_ECRITURE_BROUILLON] },
        ...(jeton !== undefined ? { startedAt: jeton } : {}),
      },
      data: { outputJsonRaw: brouillonDepuisSortie(output, contexte) as never },
    });
    return r.count > 0;
  } catch (err) {
    console.warn(
      `[content-gen-worker] brouillon non sauvegardé job=${jobId}:`,
      err instanceof Error ? err.message : err,
    );
    return false;
  }
}

type PortFiche = Pick<PrismaClient, "reviewQueue">;

/**
 * Crée la fiche de relecture SANS jamais relancer l'erreur : l'article est payé et le job
 * terminé ; relancer l'écraserait en `failed` et le ferait repayer. Un échec est journalisé ;
 * le balayage des fiches manquantes la recrée. Rend `true` si la fiche existe (créée ou déjà là).
 */
export async function creerFicheRelecture(
  db: PortFiche,
  jobId: string,
  data: Record<string, unknown>,
  journaliser: (message: string, err: unknown) => Promise<void> | void,
): Promise<boolean> {
  try {
    await db.reviewQueue.create({ data: { jobId, ...data } as never });
    return true;
  } catch (err) {
    if (estConflitUnique(err)) return true;
    console.error(
      `[content-gen-worker] création de la fiche de relecture échouée job=${jobId}:`,
      err,
    );
    try {
      await journaliser(
        `Fiche de relecture non créée : ${err instanceof Error ? err.message : String(err)}`,
        err,
      );
    } catch {
      /* journal indisponible : le balayage rattrape */
    }
    return false;
  }
}

/** Plafond par job atteint : se distingue d'une panne (reprise = needs_review, sinon cancelled). */
export class BudgetJobEpuiseError extends UnrecoverableError {
  constructor(message: string) {
    super(message);
    this.name = "BudgetJobEpuiseError";
  }
}

/**
 * Brouillon à reprendre au lieu de régénérer. Rend `null` (donc : générer) s'il n'y a pas de
 * marqueur, si la sortie est inutilisable, ou s'il s'agit d'une régénération demandée par la
 * boucle qualité (`improvementFeedback` défini) : celle-ci veut un texte NEUF.
 */
export function reprendreBrouillon(
  prev: Record<string, unknown> | null | undefined,
  improvementFeedback: string | undefined,
): GeneratorOutput | null {
  if (!prev || improvementFeedback !== undefined) return null;
  if (prev[MARQUEUR_GENERATION_TERMINEE] !== true) return null;
  if (typeof prev["title"] !== "string" || typeof prev["bodyHtml"] !== "string") return null;
  const {
    [MARQUEUR_GENERATION_TERMINEE]: _marqueur,
    [CLE_CONTEXTE_GENERATION]: _contexte,
    ...sortie
  } = prev;
  void _marqueur;
  void _contexte;
  return sortie as unknown as GeneratorOutput;
}

/**
 * Plafond de dépense CUMULÉE d'un job, toutes tentatives BullMQ et passes d'amélioration
 * confondues (0,30 $ par tentative de génération × 4 passes). Le plafond par tentative des
 * générateurs (`BUDGET_CAP_USD`) repartait de zéro à chaque tentative.
 */
export const PLAFOND_JOB_USD_DEFAUT = 1.2;

export function plafondJobUsd(
  env: Record<string, string | undefined> = process.env,
  plancherUsd = 0,
): number {
  const v = Number(env["CONTENT_GEN_PLAFOND_JOB_USD"]);
  const base = Number.isFinite(v) && v > 0 ? v : PLAFOND_JOB_USD_DEFAUT;
  // Chemin Claude actif : le plafond n'est jamais sous le plafond par article (sinon un seul
  // article légitime à 3 $ serait refusé).
  return Math.max(base, plancherUsd);
}

/**
 * Refuse sans relance une nouvelle tentative de génération si le job a déjà dépensé son
 * plafond. Registre illisible : on laisse passer (la panne de base échouera plus loin, et
 * un refus sur une lecture manquée perdrait un job sain).
 */
export async function verifierBudgetJob(
  jobId: string,
  cumul: (jobId: string) => Promise<number>,
  plafond: number,
): Promise<void> {
  let depense: number;
  try {
    depense = await cumul(jobId);
  } catch {
    return;
  }
  if (Number.isFinite(depense) && depense >= plafond) {
    throw new BudgetJobEpuiseError(
      `Budget cumulé du job épuisé : ${depense.toFixed(4)} $ dépensés (plafond ${plafond.toFixed(2)} $)`,
    );
  }
}

const CODES_OPENAI_DEFINITIFS = new Set([
  "content_filter",
  "auth_failed",
  "quota_exhausted",
  "cost_cap_reached",
]);

/**
 * Erreur OpenAI qu'aucune relance ne peut guérir (filtre de contenu, clé, quota, plafond) :
 * `UnrecoverableError`, sinon BullMQ rejoue le pipeline 5 fois et chaque essai est facturé.
 * `null` pour tout le reste (relance normale).
 */
export function erreurNonRelancableOpenAI(err: unknown): UnrecoverableError | null {
  if (
    err instanceof ProviderError &&
    err.provider === "openai" &&
    (!err.retryable || CODES_OPENAI_DEFINITIFS.has(err.code))
  ) {
    return new UnrecoverableError(err.message);
  }
  return null;
}

/** Seul le conflit d'unicité Prisma (fiche déjà créée par une tentative précédente) est toléré. */
export function estConflitUnique(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: unknown }).code === "P2002";
}

/**
 * Coût à inscrire sur un job qui échoue après des appels payés : le total du registre de coûts
 * du job (réservations comprises, on compte large). `undefined` si rien n'a été dépensé ou si le
 * registre est illisible : on n'écrit alors rien (l'échec ne doit jamais être masqué par la lecture).
 */
export async function coutAEnregistrerPourEchec(
  jobId: string,
  cumul: (jobId: string) => Promise<number>,
): Promise<number | undefined> {
  try {
    const total = await cumul(jobId);
    return Number.isFinite(total) && total > 0 ? Math.round(total * 10_000) / 10_000 : undefined;
  } catch {
    return undefined;
  }
}
