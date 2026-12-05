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
import { readContentGenConfigDirect } from "../../config-store";
import { PLAN_365 } from "../../plan-365/donnees";
import { debutJourParis } from "../../plan-365/plan-365";
import type { SujetPlan365 } from "../../plan-365/types";
import { logStep } from "../../shared/generation-log";
import type { CodeRefus } from "../codes-refus";
import { CLE_REGLAGE_CHAINE, lireReglageChaine } from "../journee";
import { lancerContenu, type IssueContenu } from "../orchestrateur";
import { PLAFOND_COUT_CONTENU_USD, type RoleChaine } from "../roles/commun";
import { chaineAllumee, ChaineEteinteError } from "../roles/interrupteur";
import { besoinDepuisSujetPlan365, sortieDepuisContenu } from "./adaptateurs";
import { ROLES_VOIE_API } from "./selection";
import { creerPortsChaine, estUrlStub } from "./ports-io";
import type { SortieGeneratorChaine } from "./adaptateurs";

/** Décision du propriétaire (Q3) : 2 contenus par jour au plus par la voie API. */
export const CONTENUS_API_PAR_JOUR_MAX = 2;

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
    }
  | {
      readonly issue: "reporte" | "en_attente" | "a_trancher";
      readonly detail: string;
      readonly coutUsd: number;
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
  plan: ReadonlyArray<SujetPlan365> = PLAN_365,
): SujetPlan365 | null {
  if (typeof inputPayload !== "object" || inputPayload === null) return null;
  const p = (inputPayload as Record<string, unknown>)["plan365"];
  if (typeof p !== "object" || p === null || Array.isArray(p)) return null;
  const { id, motCle } = p as Record<string, unknown>;
  if (typeof id !== "string" || id.trim() === "") return null;
  const sujet = plan.find((s) => s.id === id.trim());
  if (!sujet) return null;
  if (typeof motCle === "string" && motCle.trim() !== "" && motCle !== sujet.motCle) return null;
  return sujet;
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
  /** Jobs DISTINCTS (hors celui-ci) qui ont déjà dépensé par la voie API aujourd'hui (Paris). */
  readonly compterContenusDuJour: (jobId: string) => Promise<number>;
  readonly aDejaDepense: (jobId: string) => Promise<boolean>;
  readonly poserPlafondJob: (jobId: string) => Promise<void>;
  readonly coutParRole: (jobId: string) => Promise<Partial<Record<RoleChaine, number>>>;
  readonly lancer: (
    sujet: SujetPlan365,
    jobId: string,
    contentType: string,
  ) => Promise<IssueContenu>;
  readonly maintenant: () => Date;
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
  compterContenusDuJour: async (jobId) => {
    const lignes = await prisma.costLedger.groupBy({
      by: ["jobId"],
      where: {
        role: { in: [...ROLES_API] },
        timestamp: { gte: debutJourParis(new Date()) },
        jobId: { not: jobId },
      },
    });
    return lignes.length;
  },
  aDejaDepense: async (jobId) =>
    (await prisma.costLedger.count({ where: { jobId, role: { in: [...ROLES_API] } } })) > 0,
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
    if (charge["plafondJobUsd"] === PLAFOND_COUT_CONTENU_USD) return;
    await prisma.contentGenJob.update({
      where: { id: jobId },
      data: { inputPayload: { ...charge, plafondJobUsd: PLAFOND_COUT_CONTENU_USD } as never },
    });
  },
  coutParRole: async (jobId) => {
    const lignes = await prisma.costLedger.groupBy({
      by: ["role"],
      where: { jobId, role: { not: null } },
      _sum: { costUsd: true },
    });
    const sortie: Partial<Record<RoleChaine, number>> = {};
    for (const l of lignes) {
      if (l.role && ROLES_API.includes(l.role)) {
        sortie[l.role as RoleChaine] = Number(l._sum.costUsd ?? 0);
      }
    }
    return sortie;
  },
  lancer: async (sujet, jobId, contentType) =>
    lancerContenu(
      besoinDepuisSujetPlan365(sujet, jobId),
      await creerPortsChaine(jobId, contentType),
    ),
  maintenant: () => new Date(),
};

/**
 * Un contenu, du sujet du plan à l'issue. Ne lève que sur une panne d'écriture (`PanneEcriture`) :
 * BullMQ retente, et les points de reprise évitent de repayer le brief et les faits.
 */
export async function produireParChaine(
  e: { readonly jobId: string; readonly contentType: string; readonly sujet: SujetPlan365 },
  deps: DependancesFacade = dependancesReelles,
): Promise<IssueChaineJob> {
  if (deps.estStub()) {
    return { issue: "reporte", detail: "chaîne éteinte au build (URL stub)", coutUsd: 0 };
  }
  const deja = issueTerminaleEcrite(await deps.lireSortieJob(e.jobId));
  if (deja !== null) return { issue: "deja_traite", etat: deja };

  // 2 par jour : un job déjà commencé (reprise) ne compte pas contre lui-même.
  if (!(await deps.aDejaDepense(e.jobId))) {
    const faits = await deps.compterContenusDuJour(e.jobId);
    if (faits >= CONTENUS_API_PAR_JOUR_MAX) {
      return {
        issue: "reporte",
        detail: `limite de ${CONTENUS_API_PAR_JOUR_MAX} contenus par jour par la voie API atteinte`,
        coutUsd: 0,
      };
    }
  }
  await deps.poserPlafondJob(e.jobId);

  let issue: IssueContenu;
  try {
    issue = await deps.lancer(e.sujet, e.jobId, e.contentType);
  } catch (err) {
    if (err instanceof ChaineEteinteError) {
      return { issue: "reporte", detail: "chaîne éteinte ou plafond du blog Claude", coutUsd: 0 };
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
      };
    case "reporte":
      return {
        issue: "reporte",
        detail: "plafond du jour ou coupe-circuit",
        coutUsd: issue.coutUsd,
      };
    case "en_attente":
      return { issue: "en_attente", detail: issue.raison, coutUsd: issue.coutUsd };
    case "a_trancher":
      return { issue: "a_trancher", detail: issue.criteres.join(", "), coutUsd: issue.coutUsd };
  }
}

/** Lendemain 7 h (heure de Paris) : où un contenu reporté reprend, plafonds du jour remis à zéro. */
export function prochainMatinParis(maintenant: Date): Date {
  // Début du jour + 36 h tombe toujours à midi (± 1 h) du lendemain, même un jour de changement d'heure.
  const demain = debutJourParis(new Date(debutJourParis(maintenant).getTime() + 36 * 3_600_000));
  return new Date(demain.getTime() + 7 * 3_600_000);
}

/**
 * Écrit la fin d'un job dont la chaîne n'a pas rendu d'article à relire (§ 3.4). Le worker libère
 * ensuite le verrou du mot-clé et s'arrête. `a_relire` et `deja_traite` ne passent pas ici.
 *
 *  - `abandonne`  : `cancelled`, `chaine_abandon_<code>`, aucune relance, sujet pris (clé du plan) ;
 *  - `reporte`    : le job repasse `queued` ; le worker le reporte au lendemain matin (BullMQ) ;
 *  - `en_attente` / `a_trancher` : `needs_review` avec le motif ; rien n'est publié ni détruit.
 */
export async function terminerJobChaine(
  jobId: string,
  r: Exclude<IssueChaineJob, { issue: "a_relire" | "deja_traite" }>,
  debutMs: number,
): Promise<void> {
  const chaine = {
    version: 1,
    issue: r.issue,
    coutUsd: r.coutUsd,
    ...(r.issue === "abandonne" ? { code: r.code } : { detail: r.detail }),
  };
  const commun = { completedAt: new Date(), durationMs: Date.now() - debutMs, costUsd: r.coutUsd };
  if (r.issue === "reporte") {
    // Le job REPASSE `queued` : le worker le reporte au lendemain matin par BullMQ (DelayedError,
    // aucun essai consommé). Aucune issue écrite dans `outputJsonRaw` : la reprise repart des
    // points de reprise (brief et faits), sans rien repayer.
    await prisma.contentGenJob.update({
      where: { id: jobId },
      data: {
        status: "queued",
        completedAt: null,
        costUsd: r.coutUsd,
        errorMessage: `chaine_reportee: ${r.detail}`.slice(0, 1000),
      },
    });
  } else if (r.issue === "abandonne") {
    await prisma.contentGenJob.update({
      where: { id: jobId },
      data: {
        ...commun,
        status: "cancelled",
        errorMessage: `chaine_abandon_${r.code}`,
        outputJsonRaw: { chaine } as never,
      },
    });
  } else {
    await prisma.contentGenJob.update({
      where: { id: jobId },
      data: {
        ...commun,
        status: "needs_review",
        errorMessage: `chaine_${r.issue}: ${r.detail}`.slice(0, 1000),
        outputJsonRaw: { chaine } as never,
      },
    });
  }
  // Nombres et codes seulement, jamais de texte de contenu.
  await logStep(jobId, "validation", `chaîne : fin « ${r.issue} »`, {
    cout_usd: r.coutUsd,
    ...(r.issue === "abandonne" ? { code: r.code } : {}),
  }).catch(() => undefined);
}

/** Vrai quand la chaîne doit traiter CE job : interrupteurs d'environnement, origine, ET réglage console. */
export async function chaineTraiteCeJob(
  decision: boolean,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<boolean> {
  if (!decision || !chaineAllumee(env)) return false;
  return reglageConsoleAllume();
}
