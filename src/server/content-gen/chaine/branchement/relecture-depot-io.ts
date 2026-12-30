/**
 * Tâche `chaine-relecture` (lot L6a, conception du branchement § 3.3) : la chaîne relit un article
 * déposé hors de l'application. Le worker `content-gen` sait la traiter AVANT que le dépôt ne
 * l'émette (L6b, PR suivante, mise en ligne après celle-ci : fenêtre app/worker, D8b).
 *
 * Règles :
 *  - jamais de suppression de l'article humain : TOUTE issue (favorable ou non) finit en
 *    `needs_review` avec une fiche `ReviewQueue` créée par `upsert` (une seule par job) ;
 *  - chaîne éteinte ou charge illisible : repli humain, sans aucune dépense ;
 *  - idempotence : un job qui n'est plus `running_qa`, ou qui porte déjà une issue, est ignoré ;
 *  - dernière tentative BullMQ en erreur : repli humain (l'article n'est jamais caché en `running_qa`) ;
 *  - fact-check Claude en aval (marqueur `factCheckClaudePasse` posé par ce seul code, jamais par la
 *    chaîne), quand `factCheckClaudeActif` ; sinon aucun marqueur, donc jamais de publication auto ;
 *  - ne publie jamais.
 */

import { ajouterNotePhrasesSansPreuve } from "../../quality/phrases-sans-preuve-note-io";
import { prisma } from "@/lib/prisma";
import { decisionFactCheckClaude } from "../../fact-check/fact-check-claude";
import { factCheckClaudeActif } from "../../fact-check/fact-check-claude-drapeau";
import type { DecisionFactCheckClaude } from "../../fact-check/fact-check-claude";
import { CREATEUR_DEPOT } from "../../depot/depot";
import {
  CODE_BARRIERE_FACT_CHECK,
  fusionnerVerdict,
  texteAVerifier,
} from "../../depot/verification";
import { PLAN_COMPLET } from "../../plan-365/plan-complet";
import type { SujetPlan365 } from "../../plan-365/types";
import { logStep } from "../../shared/generation-log";
import type { ArticleDepose, IssueContenu } from "../orchestrateur";
import { lancerRelecture } from "../orchestrateur";
import { ChaineEteinteError } from "../roles/interrupteur";
import { articleDeposeDepuisSortie, sortieDepotApresRelecture } from "./depot-adaptateurs";
import {
  dependancesReelles,
  issueTerminaleEcrite,
  reglageConsoleAllume,
  sujetDepuisCharge,
} from "./execution-io";
import { creerPortsChaine, estUrlStub } from "./ports-io";
import {
  CLE_VERIFICATION_PAYEE,
  lireMemoireVerification,
  sansMemoireVerification,
  type MemoireVerification,
} from "../../fact-check/memoire-verification-finale";
import { plafondVerificationActif } from "../../providers/blog-claude-plafonds";
import { NOM_TACHE_RELECTURE, replierEnRelectureHumaine } from "./repli-depot-io";
import { chaineDoitTraiterDepot, type EnvChaine } from "./selection";

export { NOM_TACHE_RELECTURE, replierEnRelectureHumaine };

export interface JobARelire {
  readonly id: string;
  readonly status: string;
  readonly createdBy: string | null;
  readonly contentType: string;
  readonly inputPayload: unknown;
  readonly sortie: Record<string, unknown> | null;
  readonly coutUsd: number;
}

export interface FinRelecture {
  readonly sortie: Record<string, unknown>;
  readonly coutUsd: number;
  /** Motif écrit dans `errorMessage` : absent pour une issue favorable. */
  readonly motif: string | null;
}

export type ResultatRelecture = "a_relire" | "repli_humain" | "non_favorable" | "ignore";

export interface DependancesRelecture {
  readonly env: EnvChaine;
  readonly maintenant: () => Date;
  readonly estStub: () => boolean;
  readonly consoleAllumee: () => Promise<boolean>;
  readonly lireJob: (jobId: string) => Promise<JobARelire | null>;
  readonly poserPlafondJob: (jobId: string) => Promise<void>;
  readonly lancer: (d: ArticleDepose, jobId: string, contentType: string) => Promise<IssueContenu>;
  readonly coutParRole: typeof dependancesReelles.coutParRole;
  readonly verifierFaits: (a: {
    readonly jobId: string;
    readonly contentType: string;
    readonly texte: string;
    /** Vérification déjà payée par une tentative précédente de la même tâche. */
    readonly dejaPayee: MemoireVerification | null;
  }) => Promise<DecisionFactCheckClaude>;
  /** Passe le job en `needs_review` et crée sa fiche de relecture (une seule, `upsert`). */
  readonly terminer: (jobId: string, fin: FinRelecture) => Promise<void>;
  /**
   * Dernier recours, indépendant de la chaîne : un job encore `running_qa` passe en `needs_review`
   * avec sa fiche (`upsert`). Sans effet sur un job qui n'est plus `running_qa`.
   */
  readonly replierEnRelectureHumaine: (jobId: string, motif: string) => Promise<boolean | void>;
  readonly journaliser: (
    jobId: string,
    message: string,
    detail: Record<string, unknown>,
  ) => Promise<void>;
  readonly plan: ReadonlyArray<SujetPlan365>;
}

function journalCode(issue: IssueContenu): string {
  return issue.issue === "abandonne" ? `chaine_abandonne_${issue.code}` : `chaine_${issue.issue}`;
}

/**
 * Traite un job déposé. Ne lève que sur une panne à retenter (écriture, base) ; à la dernière
 * tentative BullMQ, la panne devient un repli humain.
 */
export async function traiterChaineRelecture(
  jobId: string,
  options: { readonly derniereTentative: boolean },
  deps: DependancesRelecture = dependancesRelecture,
): Promise<ResultatRelecture> {
  // TOUT passe par ce `try` : une erreur n'est jamais avalée et, à la dernière tentative, l'article
  // déposé part en relecture humaine (jamais caché en `running_qa`).
  try {
    return await traiter(jobId, deps);
  } catch (e) {
    if (!options.derniereTentative) throw e;
    await deps.replierEnRelectureHumaine(jobId, "chaine_erreur");
    return "repli_humain";
  }
}

async function traiter(jobId: string, deps: DependancesRelecture): Promise<ResultatRelecture> {
  const job = await deps.lireJob(jobId);
  if (job === null) return "ignore";
  if (job.createdBy !== CREATEUR_DEPOT || job.status !== "running_qa") return "ignore";
  if (issueTerminaleEcrite(job.sortie) !== null) return "ignore";
  const original = sansMemoireVerification(job.sortie ?? {});

  const repli = async (motif: string, detail?: string): Promise<ResultatRelecture> => {
    await deps.terminer(jobId, {
      sortie: {
        ...original,
        chaine: {
          version: 1,
          issue: "repli_humain",
          motif,
          ...(detail ? { detail: detail.slice(0, 500) } : {}),
        },
      },
      coutUsd: job.coutUsd,
      motif: `chaine_${motif}`,
    });
    await deps.journaliser(jobId, `chaîne : repli humain (${motif})`, { motif });
    return "repli_humain";
  };

  if (deps.estStub() || !chaineDoitTraiterDepot(deps.env) || !(await deps.consoleAllumee())) {
    return repli("eteinte");
  }
  const sujet = sujetDepuisCharge(job.inputPayload, deps.plan);
  const depose = sujet ? articleDeposeDepuisSortie(original, sujet, jobId) : null;
  if (sujet === null || depose === null) return repli("charge_illisible");

  await deps.poserPlafondJob(jobId);
  let issue: IssueContenu;
  try {
    issue = await deps.lancer(depose, jobId, job.contentType);
  } catch (e) {
    if (!(e instanceof ChaineEteinteError)) throw e;
    // Éteinte en cours de route ou plafond du blog Claude : aucune dépense de plus, l'humain tranche.
    return repli("reportee", e.message);
  }

  if (issue.issue !== "a_relire") {
    await deps.terminer(jobId, {
      sortie: {
        ...original,
        chaine: {
          version: 1,
          voie: "depot",
          issue: issue.issue,
          coutUsd: issue.coutUsd,
          ...(issue.issue === "abandonne" ? { code: issue.code } : {}),
          ...(issue.issue === "a_trancher" ? { criteres: issue.criteres } : {}),
          ...(issue.issue === "en_attente" ? { detail: issue.raison } : {}),
        },
      },
      coutUsd: job.coutUsd + issue.coutUsd,
      motif: journalCode(issue),
    });
    await deps.journaliser(jobId, `chaîne : fin « ${issue.issue} »`, { cout_usd: issue.coutUsd });
    return "non_favorable";
  }

  const parRole = await deps.coutParRole(jobId).catch(() => ({}));
  let sortie = sortieDepotApresRelecture(original, issue.contenu, sujet, { parRole });
  let coutFactCheck = 0;
  if (factCheckClaudeActif(job.contentType, deps.env)) {
    let decision: DecisionFactCheckClaude;
    try {
      decision = await deps.verifierFaits({
        jobId,
        contentType: job.contentType,
        texte: texteAVerifier(sortie),
        dejaPayee: lireMemoireVerification(job.sortie),
      });
    } catch (e) {
      // Échec fermé, comme la génération : jamais « vérifié » sur une erreur.
      decision = {
        barriere: {
          code: CODE_BARRIERE_FACT_CHECK,
          libelle: `Fact-check par Claude indisponible : article NON vérifié, relecture humaine requise (${e instanceof Error ? e.message : String(e)})`,
        },
        sources: [],
        affirmations: 0,
        coutUsd: 0,
        recherches: 0,
      } as DecisionFactCheckClaude;
    }
    const fusion = fusionnerVerdict(sortie, decision, deps.maintenant());
    sortie = fusion.sortie;
    coutFactCheck = fusion.coutUsd;
  }
  await deps.terminer(jobId, {
    sortie,
    coutUsd: job.coutUsd + issue.contenu.coutUsd + coutFactCheck,
    motif: null,
  });
  await deps.journaliser(jobId, "chaîne : à relire (dépôt)", {
    cout_usd: issue.contenu.coutUsd + coutFactCheck,
    reecritures: issue.contenu.reecrituresFaites,
  });
  return "a_relire";
}

/**
 * Range la vérification payée à côté du texte déposé, qui reste intact. Seule cette tâche écrit le
 * JSON d'un job `running_qa` déposé ; un job sorti de cet état n'est jamais touché.
 */
async function rangerVerificationPayee(jobId: string, m: MemoireVerification): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const j = await tx.contentGenJob.findUnique({
      where: { id: jobId },
      select: { outputJsonRaw: true },
    });
    const o = j?.outputJsonRaw;
    if (!o || typeof o !== "object" || Array.isArray(o)) return;
    await tx.contentGenJob.updateMany({
      where: { id: jobId, status: "running_qa" },
      data: { outputJsonRaw: { ...o, [CLE_VERIFICATION_PAYEE]: m } as never },
    });
  });
}

// ── Dépendances réelles ───────────────────────────────────────────────────────────────────────

export const dependancesRelecture: DependancesRelecture = {
  env: process.env,
  maintenant: () => new Date(),
  estStub: () => estUrlStub(),
  consoleAllumee: () => reglageConsoleAllume(),
  lireJob: async (jobId) => {
    const j = await prisma.contentGenJob.findUnique({
      where: { id: jobId },
      select: {
        id: true,
        status: true,
        createdBy: true,
        contentType: true,
        inputPayload: true,
        outputJsonRaw: true,
        costUsd: true,
      },
    });
    if (!j) return null;
    const o = j.outputJsonRaw;
    return {
      id: j.id,
      status: j.status,
      createdBy: j.createdBy,
      contentType: j.contentType,
      inputPayload: j.inputPayload,
      sortie:
        o && typeof o === "object" && !Array.isArray(o) ? (o as Record<string, unknown>) : null,
      coutUsd: Number(j.costUsd ?? 0),
    };
  },
  poserPlafondJob: (jobId) => dependancesReelles.poserPlafondJob(jobId),
  lancer: async (d, jobId, contentType) =>
    lancerRelecture(d, await creerPortsChaine(jobId, contentType)),
  coutParRole: (jobId) => dependancesReelles.coutParRole(jobId),
  verifierFaits: ({ dejaPayee, ...a }) => {
    if (!plafondVerificationActif()) return decisionFactCheckClaude(a);
    return decisionFactCheckClaude(a, undefined, {
      memoire: {
        lire: () => dejaPayee,
        enregistrer: (m) => rangerVerificationPayee(a.jobId, m),
      },
    });
  },
  terminer: async (jobId, fin) => {
    await prisma.$transaction([
      prisma.contentGenJob.update({
        where: { id: jobId },
        data: {
          status: "needs_review",
          completedAt: new Date(),
          costUsd: fin.coutUsd,
          errorMessage: fin.motif,
          outputJsonRaw: fin.sortie as never,
        },
      }),
      prisma.reviewQueue.upsert({
        where: { jobId },
        create: { jobId, status: "pending" },
        update: {},
      }),
    ]);
    // Simple note pour la personne qui relit (promesse, client nommé) : ne bloque rien, ne lève jamais.
    await ajouterNotePhrasesSansPreuve(prisma, jobId, {
      contentType: "blog_article",
      output: fin.sortie,
      inputPayload: null,
    });
  },
  replierEnRelectureHumaine: (jobId, motif) => replierEnRelectureHumaine(jobId, motif),
  journaliser: async (jobId, message, detail) => {
    await logStep(jobId, "validation", message, detail).catch(() => undefined);
  },
  plan: PLAN_COMPLET,
};
