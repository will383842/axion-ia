"use server";

/**
 * Plan 365 — retour arrière : suspendre les jobs en file du plan (clé `plan365:v1:`).
 * Appelée par un bouton CONFIRMÉ de l'écran « Plan 2027 », réservé au super administrateur.
 * Sans la confirmation explicite, rien n'est fait. Journalisée ; sans effet sur les jobs hors plan
 * ni sur ceux déjà en cours (voir `suspension-io.ts`).
 */

import { Queue } from "bullmq";
import { revalidatePath } from "next/cache";

import { requireSuperAdminWriteRateLimited } from "@/server/actions/content-gen/_auth";
import { writeAuditLog } from "@/server/content-gen/audit-log";
import { CONTENT_GEN_JOB_OPTIONS } from "@/server/content-gen/queue/job-options";
import { suspendreJobsEnFilePlan365 } from "./suspension-io";

export interface ResultatSuspensionPlan365 {
  readonly ok: boolean;
  readonly message: string;
}

let file: Queue | null = null;
function fileContentGen(): Queue | null {
  if (file) return file;
  const redisUrl = process.env.REDIS_URL;
  // Même garde que `reglages-console-io` : l'URL factice du build n'ouvre aucune file.
  if (!redisUrl || redisUrl.includes("stub.invalid")) return null;
  file = new Queue("content-gen", {
    connection: { url: redisUrl },
    defaultJobOptions: CONTENT_GEN_JOB_OPTIONS,
  });
  return file;
}

export async function suspendreJobsEnFilePlan365Action(
  _etat: ResultatSuspensionPlan365 | null,
  formData: FormData,
): Promise<ResultatSuspensionPlan365> {
  let session;
  try {
    session = await requireSuperAdminWriteRateLimited("plan365-suspension", {
      limit: 5,
      windowSec: 60,
    });
  } catch (e) {
    if (e instanceof Error && (e.message === "forbidden" || e.message === "unauthorized")) {
      return { ok: false, message: "Réservé au super administrateur. Rien n'a été suspendu." };
    }
    if (e instanceof Error && e.message.startsWith("rate_limited")) {
      return { ok: false, message: "Trop de demandes : réessayez dans une minute." };
    }
    throw e;
  }
  if (formData.get("confirme") !== "oui") {
    return { ok: false, message: "Confirmation manquante. Rien n'a été suspendu." };
  }
  const bilan = await suspendreJobsEnFilePlan365(fileContentGen());
  try {
    await writeAuditLog({
      action: "suspendreJobsEnFilePlan365",
      settingKey: "plan365:v1:*",
      newValue: bilan,
      actorUserId: session.userId,
      actorEmail: session.email,
    });
  } catch {
    // Journal best-effort : la suspension est déjà faite et lisible dans les jobs eux-mêmes.
  }
  revalidatePath(`/fr/${process.env["ADMIN_URL_PREFIX"] ?? "admin"}/content-gen/plan-2027`);
  return {
    ok: true,
    message: `${bilan.suspendus} job(s) suspendu(s) sur ${bilan.trouves} en file ; ${bilan.ignores} laissé(s) tel(s) quel(s). Le plan reste allumé : éteignez-le aussi.`,
  };
}
