/**
 * Lancement manuel d'une génération (boutons « Générer… », « Tester », génération à la demande,
 * article du baromètre) : un seul chemin, honnête et sans doublon.
 *
 * Fichier SANS "use server" : il est appelé par des actions, jamais exposé comme action.
 *
 * Ordre : refus si la file ou le coupe-circuit l'interdit (avant toute écriture) → clé
 * anti-double-clic → création → envoi en file. Si l'envoi échoue, le job est ANNULÉ (`cancelled`,
 * jamais `failed` : la relance automatique des échecs le renverrait seule).
 */
import * as Sentry from "@sentry/nextjs";
import { Queue } from "bullmq";
import { prisma } from "@/lib/prisma";
import { readKillSwitchFailSafe } from "@/server/content-gen/config-store";
import { CONTENT_GEN_JOB_OPTIONS } from "./job-options";
import {
  MESSAGE_COUPE_CIRCUIT_ACTIF,
  MESSAGE_ENVOI_ECHOUE,
  MESSAGE_FILE_INJOIGNABLE,
  MOTIF_FILE_INJOIGNABLE,
  type ResultatLancement,
} from "./lancement-manuel-messages";

type DonneesCreation = Parameters<typeof prisma.contentGenJob.create>[0]["data"];

export interface DemandeLancement {
  readonly idempotencyKey: string;
  /** Champs du job, sans la clé. */
  readonly donnees: Omit<DonneesCreation, "idempotencyKey">;
  /** Contenu envoyé à la file pour le job créé. */
  readonly chargeFile: (jobId: string) => Record<string, unknown>;
}

/** Créneau de 60 s : deux clics dans la même minute donnent la même clé. */
export function creneauAntiDoublon(): number {
  return Math.floor(Date.now() / 60_000);
}

function codeErreur(e: unknown): string | undefined {
  return typeof e === "object" && e !== null ? (e as { code?: string }).code : undefined;
}

async function jobExistant(
  idempotencyKey: string,
): Promise<{ id: string; status: string; errorMessage: string | null } | null> {
  return prisma.contentGenJob.findUnique({
    where: { idempotencyKey },
    select: { id: true, status: true, errorMessage: true },
  });
}

/** Réponse pour une clé déjà connue : le job existant, ou le refus s'il avait été annulé au lancement. */
function reponseJobExistant(job: {
  id: string;
  status: string;
  errorMessage: string | null;
}): ResultatLancement {
  if (job.status === "cancelled" && job.errorMessage === MOTIF_FILE_INJOIGNABLE) {
    return { ok: false, message: MESSAGE_ENVOI_ECHOUE };
  }
  return { ok: true, jobId: job.id, dejaLance: true };
}

export async function lancerGenerationManuelle(
  demande: DemandeLancement,
): Promise<ResultatLancement> {
  const redisUrl = process.env["REDIS_URL"];
  if (!redisUrl || redisUrl.includes("stub.invalid")) {
    return { ok: false, message: MESSAGE_FILE_INJOIGNABLE };
  }
  const coupeCircuit = await readKillSwitchFailSafe();
  if (coupeCircuit.active) {
    return { ok: false, message: MESSAGE_COUPE_CIRCUIT_ACTIF };
  }

  const deja = await jobExistant(demande.idempotencyKey);
  if (deja) return reponseJobExistant(deja);

  let jobId: string;
  try {
    const cree = await prisma.contentGenJob.create({
      data: { ...demande.donnees, idempotencyKey: demande.idempotencyKey } as DonneesCreation,
      select: { id: true },
    });
    jobId = cree.id;
  } catch (e) {
    if (codeErreur(e) === "P2002") {
      const concurrent = await jobExistant(demande.idempotencyKey);
      if (concurrent) return reponseJobExistant(concurrent);
    }
    throw e;
  }

  const file = new Queue("content-gen", {
    // Redis injoignable : on abandonne vite (pas de reconnexion infinie, pas d'attente sans fin).
    connection: {
      url: redisUrl,
      connectTimeout: 5000,
      commandTimeout: 5000,
      maxRetriesPerRequest: 1,
      retryStrategy: () => null,
    },
    defaultJobOptions: CONTENT_GEN_JOB_OPTIONS,
  });
  // Sans écouteur, une erreur de connexion deviendrait une exception non rattrapée.
  file.on("error", () => undefined);
  try {
    await file.add("generate", demande.chargeFile(jobId), { jobId: `gen-${jobId}` });
    return { ok: true, jobId, dejaLance: false };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "lancement-manuel" } });
    // `cancelled` et non `failed` ; gardé sur `queued` pour ne jamais écraser un job déjà pris.
    await prisma.contentGenJob.updateMany({
      where: { id: jobId, status: "queued" },
      data: { status: "cancelled", errorMessage: MOTIF_FILE_INJOIGNABLE, completedAt: new Date() },
    });
    // Si la file a reçu le travail malgré l'erreur (délai dépassé), le worker ne s'arrête pas sur
    // `cancelled` : on retire l'entrée, au mieux.
    try {
      await file.remove(`gen-${jobId}`);
    } catch {
      /* file injoignable : rien de plus à faire */
    }
    return { ok: false, message: MESSAGE_ENVOI_ECHOUE };
  } finally {
    await file.close().catch(() => undefined);
  }
}
