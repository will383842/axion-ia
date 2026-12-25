/**
 * « Demander des modifications » : les deux lectures/écritures du worker, hors des fichiers de
 * workers (qui sont réécrits ailleurs). Les règles sont dans `demande-humaine.ts` (pur).
 */
import { prisma } from "@/lib/prisma";
import { logGeneration } from "@/server/content-gen/shared/generation-log";
import {
  approuvéeParHumainAvant,
  demandeDejaPosee,
  statutSortieGeneration,
  texteDemande,
  type FicheSortie,
} from "./demande-humaine";

/** Statut de la fiche de relecture du job : `null` = pas de fiche, `"illisible"` = erreur de lecture. */
export async function lireStatutFiche(jobId: string): Promise<string | null> {
  try {
    const f = await prisma.reviewQueue.findUnique({
      where: { jobId },
      select: { status: true },
    });
    return f?.status ?? null;
  } catch {
    return "illisible";
  }
}

/** Fiche du job : `null` = pas de fiche, `"illisible"` = erreur de lecture. */
async function lireFicheSortie(jobId: string): Promise<FicheSortie | null | "illisible"> {
  try {
    return await prisma.reviewQueue.findUnique({
      where: { jobId },
      select: { status: true, reviewedBy: true, reviewedAt: true },
    });
  } catch {
    return "illisible";
  }
}

/**
 * Statut de sortie du générateur, corrigé si le relecteur a demandé des modifications. Avec
 * `debut` (début de l'exécution), une fiche approuvée par un humain AVANT ce début impose aussi la
 * relecture : le texte écrit par cette exécution n'a pas été lu par lui.
 */
export async function statutSortieSelonFiche<S extends string>(
  statut: S,
  jobId: string,
  debut?: Date,
): Promise<S | "needs_review"> {
  const fiche = await lireFicheSortie(jobId);
  const ficheStatut = fiche === "illisible" ? "illisible" : (fiche?.status ?? null);
  if (statutSortieGeneration(statut, ficheStatut) === "needs_review") return "needs_review";
  if (debut && fiche !== "illisible" && approuvéeParHumainAvant(fiche, debut)) {
    return "needs_review";
  }
  return statut;
}

export interface JobPourDemande {
  readonly id: string;
  readonly status: string;
  readonly contentType: string;
  readonly targetSearchIntent: string | null;
  readonly inputPayload: unknown;
  readonly outputJsonRaw: unknown;
  readonly qualityImprovementAttempts: number;
  /** Jeton d'exécution lu avec le job : un job relancé entre-temps n'est plus le nôtre. */
  readonly startedAt: Date | null;
}

export interface FileEnvoi {
  add(name: string, data: unknown, opts: { jobId: string }): Promise<unknown>;
}

const objet = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/**
 * Rend la fiche à la relecture : `needs_edits` → `pending`, relecteur et date effacés. À appeler
 * quand une régénération demandée par un humain s'arrête sans produire de nouvel article.
 * Rend `true` si une fiche a été remise en attente (sinon : pas de fiche bloquée, rien à faire).
 */
export async function rendreFicheALaRelecture(jobId: string): Promise<boolean> {
  const r = await prisma.reviewQueue.updateMany({
    where: { jobId, status: "needs_edits" },
    data: { status: "pending", reviewedBy: null, reviewedAt: null },
  });
  return r.count > 0;
}

/**
 * Même remise, en best-effort : une panne de la base ne change jamais l'issue du job (déjà écrit).
 * Le balayage des fiches reprend ce que cet appel n'a pas pu faire.
 */
export async function rendreFicheSansEchec(jobId: string): Promise<boolean> {
  try {
    return await rendreFicheALaRelecture(jobId);
  } catch (err) {
    console.warn(
      `[demande-humaine] fiche non remise en relecture job=${jobId}:`,
      err instanceof Error ? err.message : err,
    );
    return false;
  }
}

/** Idem pour plusieurs jobs annulés d'un coup (annulation de campagne) ; ne touche que `needs_edits`. */
export async function rendreFichesDesJobsAnnules(jobIds: readonly string[]): Promise<number> {
  if (jobIds.length === 0) return 0;
  try {
    const r = await prisma.reviewQueue.updateMany({
      where: { status: "needs_edits", job: { id: { in: [...jobIds] }, status: "cancelled" } },
      data: { status: "pending", reviewedBy: null, reviewedAt: null },
    });
    return r.count;
  } catch (err) {
    console.warn(
      "[demande-humaine] fiches non remises en relecture (annulation de campagne):",
      err instanceof Error ? err.message : err,
    );
    return 0;
  }
}

/** Demande humaine en cours sur ce job (fiche `needs_edits` avec consigne), sinon `null`. */
export async function lireDemandeHumaine(
  jobId: string,
): Promise<{ reviewedAt: Date; reviewNotes: string } | null> {
  const fiche = await prisma.reviewQueue.findUnique({
    where: { jobId },
    select: { status: true, reviewNotes: true, reviewedAt: true },
  });
  if (
    !fiche ||
    fiche.status !== "needs_edits" ||
    !fiche.reviewedAt ||
    !fiche.reviewNotes ||
    fiche.reviewNotes.trim().length === 0
  ) {
    return null;
  }
  return { reviewedAt: fiche.reviewedAt, reviewNotes: fiche.reviewNotes };
}

/**
 * Appelée par la boucle qualité après la lecture du job et ses gardes. Si la fiche est
 * `needs_edits` avec une consigne : PAS de juge ; la consigne est posée dans `judgeIssues`
 * (marqueur daté), UN essai est compté et UNE régénération part avec la clé de cet essai.
 * Marqueur déjà présent (rejeu BullMQ, balayage) : rien n'est recompté, même clé renvoyée.
 * Échec d'envoi : job en `needs_review`, fiche en `pending`, journal explicite.
 * Rend `true` quand la demande a été prise en charge (le worker s'arrête là).
 */
export async function appliquerDemandeHumaine(
  job: JobPourDemande,
  file: FileEnvoi | null,
): Promise<boolean> {
  const fiche = await prisma.reviewQueue.findUnique({
    where: { jobId: job.id },
    select: { status: true, reviewNotes: true, reviewedAt: true },
  });
  if (
    !fiche ||
    fiche.status !== "needs_edits" ||
    !fiche.reviewedAt ||
    !fiche.reviewNotes ||
    fiche.reviewNotes.trim().length === 0 ||
    job.status !== "quality_improving"
  ) {
    return false;
  }

  let essai = job.qualityImprovementAttempts;
  if (!demandeDejaPosee(job.outputJsonRaw, fiche.reviewedAt)) {
    const pris = await prisma.contentGenJob.updateMany({
      // Gardé sur le compteur lu : deux passages simultanés ne comptent qu'un essai.
      where: {
        id: job.id,
        status: "quality_improving",
        startedAt: job.startedAt,
        qualityImprovementAttempts: job.qualityImprovementAttempts,
      },
      data: {
        qualityImprovementAttempts: { increment: 1 },
        outputJsonRaw: {
          ...objet(job.outputJsonRaw),
          judgeIssues: texteDemande(fiche.reviewedAt, fiche.reviewNotes),
        } as never,
      },
    });
    if (pris.count === 0) return true; // un autre passage l'a prise : il envoie.
    essai = job.qualityImprovementAttempts + 1;
  }

  try {
    if (!file) throw new Error("file content-gen indisponible (REDIS_URL absent)");
    await file.add(
      "generate",
      {
        contentGenJobId: job.id,
        contentType: job.contentType,
        targetSearchIntent: job.targetSearchIntent,
        inputPayload: objet(job.inputPayload),
      },
      { jobId: `content-gen-improve-${essai}-${job.id}` },
    );
  } catch (err) {
    const retire = await prisma.contentGenJob.updateMany({
      where: { id: job.id, status: "quality_improving", startedAt: job.startedAt },
      data: { status: "needs_review" },
    });
    // Le job a pu être annulé entre-temps : on ne touche alors pas à la fiche.
    if (retire.count > 0) {
      await prisma.reviewQueue.updateMany({
        where: { jobId: job.id, status: "needs_edits" },
        data: { status: "pending", reviewedBy: null, reviewedAt: null },
      });
    }
    await logGeneration({
      jobId: job.id,
      level: "error",
      step: "quality_loop_pass",
      message: `Demande de modifications non envoyée à la régénération (${err instanceof Error ? err.message : "erreur inconnue"}) : retour en relecture, rien n'a été réécrit.`,
    });
  }
  return true;
}
