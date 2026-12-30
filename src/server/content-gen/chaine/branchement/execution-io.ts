/**
 * Façade d'exécution de la voie API (lot L4, conception du branchement § 3.2 et § 3.4).
 *
 * Le worker de génération appelle `produireParChaine` à la place de `genererArticle()` quand
 * `chaineDoitTraiter` est vrai ; sinon RIEN de ce fichier n'est atteint (éteint = inchangé).
 * Placée dans `chaine/` (garde `contrat-roles.spec.ts` : le worker n'importe jamais `chaine/roles`).
 *
 * Ce que la façade garantit :
 *  - éteinte au build (URL stub) ou réglage console éteint : aucune requête ;
 *  - idempotence : un job qui porte déjà une issue terminale ne repaie rien (`deja_traite`) ;
 *  - 2 contenus par jour au plus par la voie API (décision du propriétaire, aucun plafond relevé) ;
 *  - plafond de 3 $ du job ENTIER : posé sur `inputPayload.plafondJobUsd`, que la réservation du
 *    blog Claude contrôle pour la chaîne comme pour le fact-check en aval ;
 *  - la chaîne ne publie jamais : l'issue favorable est `a_relire`, la suite (image, fact-check
 *    Claude, doctrine, barrières, porte du point final, statut) reste celle du worker.
 */

import { prisma } from "@/lib/prisma";
import { lireDepensesParRoleDuJob } from "@/server/seo-pilotage/lecture-unique/depenses";
import { redis } from "@/lib/redis";
import { readContentGenConfigDirect } from "../../config-store";
import { PLAN_COMPLET } from "../../plan-365/plan-complet";
import { debutJourParis, jourParis } from "../../plan-365/plan-365";
import type { SujetPlan365 } from "../../plan-365/types";
import { logStep } from "../../shared/generation-log";
import {
  estAbandonBudgetChaine,
  motifAttenteBudget,
  rallongeBudgetUsd,
} from "../../queue/budget-article";
import { signalerBudgetArticle } from "../../queue/budget-article-alerte";
import { coutToutesPasses } from "../../queue/reprise-et-budget";
import { coutCumuleJobUsd } from "../../providers/blog-claude-ledger";
import type { CodeRefus } from "../codes-refus";
import {
  CLE_REGLAGE_CHAINE,
  CONTENUS_API_PAR_JOUR_DEFAUT,
  contenusApiParJour,
  lireReglageChaine,
} from "../journee";
import { lancerContenu, type IssueContenu } from "../orchestrateur";
import { PLAFOND_COUT_CONTENU_USD, type RoleChaine } from "../roles/commun";
import { chaineAllumee, ChaineEteinteError } from "../roles/interrupteur";
import { besoinDepuisSujetPlan365, sortieDepuisContenu } from "./adaptateurs";
import { ROLES_VOIE_API } from "./selection";
import {
  MESSAGE_CARTE_INDISPONIBLE,
  NB_REPORTS_CARTE_MAX,
  creerPortsChaine,
  estUrlStub,
  revaliderBriefAbandonne,
} from "./ports-io";
import type { SortieGeneratorChaine } from "./adaptateurs";

/** Défaut (décision Q3) : 2 contenus par jour par la voie API ; réglable (`contenusApiParJour`). */
export const CONTENUS_API_PAR_JOUR_MAX = CONTENUS_API_PAR_JOUR_DEFAUT;

/**
 * Place du jour : un seul script Redis (donc atomique) — le job qui a déjà sa place la garde, sinon
 * il en prend une tant qu'il en reste. Rend 1 (place) ou 0 (plus de place).
 */
const SCRIPT_PLACE_DU_JOUR = `
if redis.call('SISMEMBER', KEYS[1], ARGV[1]) == 1 then return 1 end
if redis.call('SCARD', KEYS[1]) >= tonumber(ARGV[2]) then return 0 end
redis.call('SADD', KEYS[1], ARGV[1])
redis.call('EXPIRE', KEYS[1], tonumber(ARGV[3]))
return 1
`;

export type IssueChaineJob =
  | {
      readonly issue: "a_relire";
      readonly sortie: SortieGeneratorChaine;
      readonly coutUsd: number;
    }
  | {
      readonly issue: "abandonne";
      readonly code: CodeRefus;
      readonly raison: string;
      readonly coutUsd: number;
      /** Dernier texte payé, gardé dans le résultat du job (aucune migration). */
      readonly texteConserve?: {
        directAnswer: string;
        bodyHtml: string;
        faq: ReadonlyArray<{ question: string; answer: string }>;
      };
    }
  | {
      readonly issue: "reporte" | "en_attente" | "a_trancher";
      readonly detail: string;
      readonly coutUsd: number;
      /** Report « carte indisponible » : rang du report (1, 2…), écrit dans le message du job. */
      readonly reportsCarte?: number;
    }
  | { readonly issue: "deja_traite"; readonly etat: string };

/** Issues qui ferment le dossier : au-delà, le job ne repaie rien. */
export const ISSUES_TERMINALES: ReadonlyArray<string> = ["a_relire", "abandonne"];

/**
 * Sujet du plan 365 d'un job. La charge du job (`chargeUtilePlan365`) ne porte que l'identifiant,
 * le mot-clé, le jour, le CTA et le modèle : la question, l'intention, la cible et les champs de
 * cadrage viennent du PLAN lui-même, retrouvé par son identifiant. Un identifiant inconnu, ou un
 * mot-clé de la charge qui contredit le plan, rend `null` (le job suit alors le chemin d'avant).
 */
export function sujetDepuisCharge(
  inputPayload: unknown,
  plan: ReadonlyArray<SujetPlan365> = PLAN_COMPLET,
): SujetPlan365 | null {
  if (typeof inputPayload !== "object" || inputPayload === null) return null;
  const p = (inputPayload as Record<string, unknown>)["plan365"];
  if (typeof p !== "object" || p === null || Array.isArray(p)) return null;
  const { id, motCle } = p as Record<string, unknown>;
  if (typeof id !== "string" || id.trim() === "") return null;
  const sujet = plan.find((s) => s.id === id.trim());
  if (!sujet) return null;
  // Deux formes acceptées : la nouvelle (`motCle` du plan) et l'ancienne, d'avant #3948, où le
  // mot-clé du job était la question/le titre. Les jobs et dépôts déjà créés restent lisibles.
  if (
    typeof motCle === "string" &&
    motCle.trim() !== "" &&
    motCle.trim() !== sujet.motCle &&
    motCle.trim() !== sujet.question
  ) {
    return null;
  }
  return sujet;
}

/** Plafond du jour de la voie API : réglage console, sinon 2. Illisible ou en panne = 2 (jamais plus). */
export async function lirePlafondApiParJour(): Promise<number> {
  try {
    return contenusApiParJour(
      lireReglageChaine(await readContentGenConfigDirect<unknown>(CLE_REGLAGE_CHAINE, null)),
    );
  } catch {
    return CONTENUS_API_PAR_JOUR_DEFAUT;
  }
}

/** Réglage de la console (`chaine_editoriale`) : éteint par défaut, illisible = éteint. */
export async function reglageConsoleAllume(): Promise<boolean> {
  try {
    return lireReglageChaine(await readContentGenConfigDirect<unknown>(CLE_REGLAGE_CHAINE, null))
      .actif;
  } catch {
    return false;
  }
}

/** Issue terminale déjà écrite dans `outputJsonRaw.chaine`, sinon `null`. */
export function issueTerminaleEcrite(outputJsonRaw: unknown): string | null {
  if (typeof outputJsonRaw !== "object" || outputJsonRaw === null) return null;
  const c = (outputJsonRaw as Record<string, unknown>)["chaine"];
  if (typeof c !== "object" || c === null) return null;
  const issue = (c as Record<string, unknown>)["issue"];
  return typeof issue === "string" && ISSUES_TERMINALES.includes(issue) ? issue : null;
}

export interface DependancesFacade {
  readonly estStub: () => boolean;
  readonly lireSortieJob: (jobId: string) => Promise<unknown>;
  /**
   * Prend une des places du jour (Paris) de la voie API, de façon ATOMIQUE (ensemble Redis :
   * `SADD` puis `SCARD`, la place est rendue si le compte dépasse). Un job qui a déjà sa place
   * aujourd'hui (reprise) la garde. Toute erreur = pas de place (échec fermé).
   */
  readonly prendrePlaceDuJour: (jobId: string) => Promise<boolean>;
  readonly poserPlafondJob: (jobId: string) => Promise<void>;
  readonly coutParRole: (jobId: string) => Promise<Partial<Record<RoleChaine, number>>>;
  readonly lancer: (
    sujet: SujetPlan365,
    jobId: string,
    contentType: string,
  ) => Promise<IssueContenu>;
  readonly maintenant: () => Date;
  /** Reports consécutifs « carte indisponible » déjà écrits sur le job (0 si aucun). */
  readonly lireReportsCarte: (jobId: string) => Promise<number>;
}

const MARQUE_REPORT_CARTE = /\[report (\d+)\/\d+\]/;

/** Rang du dernier report « carte indisponible » lu dans le message du job ; 0 si c'est une autre cause. */
export function reportsCarteDepuisMessage(errorMessage: string | null | undefined): number {
  if (!errorMessage?.startsWith("chaine_reportee: " + MESSAGE_CARTE_INDISPONIBLE)) return 0;
  const m = MARQUE_REPORT_CARTE.exec(errorMessage);
  return m ? Number(m[1]) : 0;
}

const ROLES_API: ReadonlyArray<string> = ROLES_VOIE_API;

export const dependancesReelles: DependancesFacade = {
  estStub: () => estUrlStub(),
  lireSortieJob: async (jobId) =>
    (
      await prisma.contentGenJob.findUnique({
        where: { id: jobId },
        select: { outputJsonRaw: true },
      })
    )?.outputJsonRaw,
  prendrePlaceDuJour: async (jobId) => {
    try {
      const cle = `chaine:api:jour:${jourParis(new Date())}`;
      const r = await redis.eval(
        SCRIPT_PLACE_DU_JOUR,
        1,
        cle,
        jobId,
        String(await lirePlafondApiParJour()),
        String(3 * 86_400),
      );
      return Number(r) === 1;
    } catch {
      return false;
    }
  },
  poserPlafondJob: async (jobId) => {
    const j = await prisma.contentGenJob.findUnique({
      where: { id: jobId },
      select: { inputPayload: true },
    });
    const charge =
      typeof j?.inputPayload === "object" &&
      j.inputPayload !== null &&
      !Array.isArray(j.inputPayload)
        ? (j.inputPayload as Record<string, unknown>)
        : {};
    // 3 $, plus les rallonges accordées à la main : sans elles, la reprise serait refusée aussitôt.
    const plafond = PLAFOND_COUT_CONTENU_USD + rallongeBudgetUsd(charge);
    if (charge["plafondJobUsd"] === plafond) return;
    await prisma.contentGenJob.update({
      where: { id: jobId },
      data: { inputPayload: { ...charge, plafondJobUsd: plafond } as never },
    });
  },
  coutParRole: async (jobId) => {
    const lignes = await lireDepensesParRoleDuJob(prisma, jobId);
    const sortie: Partial<Record<RoleChaine, number>> = {};
    for (const l of lignes) {
      if (ROLES_API.includes(l.role)) sortie[l.role as RoleChaine] = l.usd;
    }
    return sortie;
  },
  lancer: async (sujet, jobId, contentType) =>
    lancerContenu(
      besoinDepuisSujetPlan365(sujet, jobId),
      await creerPortsChaine(jobId, contentType),
    ),
  maintenant: () => new Date(),
  lireReportsCarte: async (jobId) =>
    reportsCarteDepuisMessage(
      (
        await prisma.contentGenJob.findUnique({
          where: { id: jobId },
          select: { errorMessage: true },
        })
      )?.errorMessage,
    ),
};

/**
 * Un contenu, du sujet du plan à l'issue. Ne lève que sur une panne d'écriture (`PanneEcriture`) :
 * BullMQ retente, et les points de reprise évitent de repayer le brief et les faits.
 */
export async function produireParChaine(
  e: {
    readonly jobId: string;
    readonly contentType: string;
    readonly sujet: SujetPlan365;
    /** Article test de la console (C24) : ne prend AUCUNE place du jour de la voie API. */
    readonly essai?: boolean;
  },
  deps: DependancesFacade = dependancesReelles,
): Promise<IssueChaineJob> {
  if (deps.estStub()) {
    return { issue: "reporte", detail: "chaîne éteinte au build (URL stub)", coutUsd: 0 };
  }
  const deja = issueTerminaleEcrite(await deps.lireSortieJob(e.jobId));
  if (deja !== null) return { issue: "deja_traite", etat: deja };

  // 2 par jour, place prise AVANT le premier appel payant et de façon atomique (plusieurs jobs en
  // parallèle ne passent jamais ensemble). Un job qui a déjà sa place du jour la garde (reprise).
  // L'article test (marque `essaiPlan2027`) ne prend pas de place : il ne doit ni retarder un
  // contenu du plan ni être reporté par le plafond du jour (sa dépense reste comptée en dollars).
  if (e.essai !== true && !(await deps.prendrePlaceDuJour(e.jobId))) {
    return {
      issue: "reporte",
      detail: "limite de contenus par jour par la voie API atteinte",
      coutUsd: 0,
    };
  }
  await deps.poserPlafondJob(e.jobId);

  let issue: IssueContenu;
  try {
    issue = await deps.lancer(e.sujet, e.jobId, e.contentType);
  } catch (err) {
    if (err instanceof ChaineEteinteError) {
      // Le message de l'erreur est repris tel quel (ex. « carte des requêtes indisponible »).
      // Note : la place du jour prise plus haut n'est PAS rendue. Le job reporté (BullMQ) la garde
      // à la reprise (« un job qui a déjà sa place la garde ») ; elle n'est perdue que s'il ne
      // reprend jamais le même jour, ce qui coûte au plus un contenu de ce jour-là.
      if (err.message === MESSAGE_CARTE_INDISPONIBLE) {
        // Une carte vide reportait le job sans fin, chaque jour : au-delà du plafond, un humain tranche.
        const rang = (await deps.lireReportsCarte(e.jobId).catch(() => 0)) + 1;
        if (rang >= NB_REPORTS_CARTE_MAX) {
          return {
            issue: "a_trancher",
            detail: `${err.message} : ${rang} reports consécutifs`,
            coutUsd: 0,
          };
        }
        return { issue: "reporte", detail: err.message, coutUsd: 0, reportsCarte: rang };
      }
      return { issue: "reporte", detail: err.message, coutUsd: 0 };
    }
    throw err;
  }

  switch (issue.issue) {
    case "a_relire": {
      const parRole = await deps.coutParRole(e.jobId).catch(() => ({}));
      return {
        issue: "a_relire",
        sortie: sortieDepuisContenu(issue.contenu, e.sujet, { parRole }),
        coutUsd: issue.contenu.coutUsd,
      };
    }
    case "abandonne":
      return {
        issue: "abandonne",
        code: issue.code,
        raison: issue.raison,
        coutUsd: issue.coutUsd,
        ...(issue.texteConserve !== undefined ? { texteConserve: issue.texteConserve } : {}),
      };
    case "reporte":
      return {
        issue: "reporte",
        detail: issue.detail ?? "plafond du jour ou coupe-circuit",
        coutUsd: issue.coutUsd,
      };
    case "en_attente":
      return { issue: "en_attente", detail: issue.raison, coutUsd: issue.coutUsd };
    case "a_trancher":
      return { issue: "a_trancher", detail: issue.criteres.join(", "), coutUsd: issue.coutUsd };
  }
}

/** Lendemain 7 h (heure de Paris), plus un étalement (les reportés ne se réveillent pas tous ensemble) : où un contenu reporté reprend, plafonds du jour remis à zéro. */
export function prochainMatinParis(maintenant: Date, etalementMinutes = 0): Date {
  // Début du jour + 36 h tombe toujours à midi (± 1 h) du lendemain, même un jour de changement d'heure.
  const demain = debutJourParis(new Date(debutJourParis(maintenant).getTime() + 36 * 3_600_000));
  return new Date(demain.getTime() + 7 * 3_600_000 + Math.max(0, etalementMinutes) * 60_000);
}

function ouProprietaire(jobId: string, jeton?: Date | null) {
  return {
    id: jobId,
    status: { not: "cancelled" as const },
    ...(jeton !== undefined ? { startedAt: jeton } : {}),
  };
}

/**
 * Écrit la fin d'un job dont la chaîne n'a pas rendu d'article à relire (§ 3.4). Le worker libère
 * ensuite le verrou du mot-clé et s'arrête. `a_relire` et `deja_traite` ne passent pas ici.
 *
 *  - `abandonne`  : `cancelled`, `chaine_abandon_<code>`, aucune relance, sujet pris (clé du plan) ;
 *    sauf budget de l'article atteint : `needs_review`, en attente d'une rallonge ;
 *  - `reporte`    : le job repasse `queued` ; le worker le reporte au lendemain matin (BullMQ) ;
 *  - `en_attente` / `a_trancher` : `needs_review` avec le motif ; rien n'est publié ni détruit.
 */
export async function terminerJobChaine(
  jobId: string,
  r: Exclude<IssueChaineJob, { issue: "a_relire" | "deja_traite" }>,
  debutMs: number,
  jeton?: Date | null,
): Promise<boolean> {
  // Écritures conditionnelles : un job annulé (ou relancé : `startedAt` ≠ jeton) n'est jamais
  // réécrit, et rien n'est alors journalisé.
  const ou = ouProprietaire(jobId, jeton);
  const chaine = {
    version: 1,
    issue: r.issue,
    coutUsd: r.coutUsd,
    ...(r.issue === "abandonne" ? { code: r.code } : { detail: r.detail }),
  };
  let ecrit: { count: number };
  const commun = {
    completedAt: new Date(),
    durationMs: Date.now() - debutMs,
    costUsd: await coutToutesPasses(jobId, r.coutUsd, coutCumuleJobUsd),
  };
  if (r.issue === "reporte") {
    // Le job REPASSE `queued` : le worker le reporte au lendemain matin par BullMQ (DelayedError,
    // aucun essai consommé). Aucune issue écrite dans `outputJsonRaw` : la reprise repart des
    // points de reprise (brief et faits), sans rien repayer.
    ecrit = await prisma.contentGenJob.updateMany({
      where: ou,
      data: {
        status: "queued",
        completedAt: null,
        errorMessage: `chaine_reportee: ${r.detail}${
          r.reportsCarte ? ` [report ${r.reportsCarte}/${NB_REPORTS_CARTE_MAX}]` : ""
        }`.slice(0, 1000),
      },
    });
  } else if (r.issue === "abandonne" && estAbandonBudgetChaine(r.code, r.raison)) {
    // Budget de l'article : il attend. Aucune issue terminale écrite, la relance reprend le
    // brief et les faits déjà payés.
    const avecTexte = r.texteConserve !== undefined;
    ecrit = await prisma.contentGenJob.updateMany({
      where: ou,
      data: {
        ...commun,
        status: "needs_review",
        errorMessage: motifAttenteBudget(avecTexte, r.raison),
        outputJsonRaw: {
          chaine: { ...chaine, issue: "attente_budget" },
          ...(r.texteConserve !== undefined ? { texteConserve: r.texteConserve } : {}),
        } as never,
      },
    });
    if (ecrit.count > 0) {
      await revaliderBriefAbandonne(jobId);
      if (avecTexte) {
        await prisma.reviewQueue
          .create({ data: { jobId, status: "pending" } })
          .catch(() => undefined);
      }
      const j = await prisma.contentGenJob
        .findUnique({ where: { id: jobId }, select: { inputPayload: true } })
        .catch(() => null);
      await signalerBudgetArticle(jobId, j?.inputPayload, avecTexte);
    }
  } else if (r.issue === "abandonne") {
    ecrit = await prisma.contentGenJob.updateMany({
      where: ou,
      data: {
        ...commun,
        status: "cancelled",
        errorMessage: `chaine_abandon_${r.code}`,
        // Le texte déjà payé n'est pas jeté : il reste lisible dans le résultat du job.
        outputJsonRaw: {
          chaine,
          ...(r.texteConserve !== undefined
            ? {
                texteConserve: {
                  directAnswer: r.texteConserve.directAnswer.slice(0, 5_000),
                  bodyHtml: r.texteConserve.bodyHtml.slice(0, 80_000),
                  faq: r.texteConserve.faq.slice(0, 20),
                },
              }
            : {}),
        } as never,
      },
    });
  } else {
    ecrit = await prisma.contentGenJob.updateMany({
      where: ou,
      data: {
        ...commun,
        status: "needs_review",
        errorMessage: `chaine_${r.issue}: ${r.detail}`.slice(0, 1000),
        outputJsonRaw: { chaine } as never,
      },
    });
  }
  // Faux : annulé ou relancé, rien n'a été écrit. L'appelant ne reporte ni ne libère rien à tort.
  if (ecrit.count === 0) return false;
  // Nombres et codes seulement, jamais de texte de contenu.
  await logStep(jobId, "validation", `chaîne : fin « ${r.issue} »`, {
    cout_usd: r.coutUsd,
    ...(r.issue === "abandonne" ? { code: r.code } : {}),
  }).catch(() => undefined);
  return true;
}

/** Vrai quand la chaîne doit traiter CE job : interrupteurs d'environnement, origine, ET réglage console. */
export async function chaineTraiteCeJob(
  decision: boolean,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<boolean> {
  if (!decision || !chaineAllumee(env)) return false;
  return reglageConsoleAllume();
}

/**
 * Reprise en aval d'un job que la chaîne a déjà traité (retentative BullMQ après un échec survenu
 * APRÈS l'écriture de `outputJsonRaw`). Rien n'est repayé et rien n'est perdu :
 *  - `a_relire` : le job passe en `needs_review` avec sa fiche de relecture (`upsert`, une seule) ;
 *    la publication automatique est abandonnée pour ce job, un humain relit ;
 *  - `abandonne` : `cancelled`, comme à la première passe ;
 *  - tout autre état d'avant (déjà en relecture, approuvé, publié) est laissé tel quel.
 */
export async function reprendreEnAvalChaine(
  jobId: string,
  etat: string,
  statutAvant: string,
  jeton?: Date | null,
): Promise<boolean> {
  const ou = ouProprietaire(jobId, jeton);
  const reprenable = ["failed", "running", "queued", "pending"].includes(statutAvant);
  if (!reprenable) {
    const rendu = await prisma.contentGenJob.updateMany({
      where: ou,
      data: { status: statutAvant as never },
    });
    return rendu.count > 0;
  }
  if (etat === "a_relire") {
    return prisma.$transaction(async (tx) => {
      const r = await tx.contentGenJob.updateMany({
        where: ou,
        data: { status: "needs_review", completedAt: new Date(), errorMessage: null },
      });
      // Annulé ou relancé : aucune fiche.
      if (r.count === 0) return false;
      await tx.reviewQueue.upsert({
        where: { jobId },
        create: { jobId, status: "pending" },
        update: {},
      });
      // Une approbation antérieure à cette exécution portait un autre texte : elle tombe.
      if (jeton) {
        await tx.reviewQueue.updateMany({
          where: { jobId, status: { in: ["approved", "promoted_t1"] }, reviewedAt: { lt: jeton } },
          data: { status: "pending", reviewedBy: null, reviewedAt: null },
        });
      }
      return true;
    });
  }
  const fin = await prisma.contentGenJob.updateMany({
    where: ou,
    data: { status: "cancelled", completedAt: new Date() },
  });
  return fin.count > 0;
}
