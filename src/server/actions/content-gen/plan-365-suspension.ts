"use server";

/**
 * Plan 365 — retour arrière : suspendre les jobs en file du plan (clé `plan365:v1:`). Réservé au
 * super administrateur, journalisé, sans effet sur les jobs hors plan ni sur ceux déjà en cours.
 */

import { Queue } from "bullmq";

import { writeAuditLog } from "@/server/content-gen/audit-log";
import {
  suspendreJobsEnFilePlan365,
  type BilanSuspensionPlan365,
} from "@/server/content-gen/plan-365/suspension-io";
import { CONTENT_GEN_JOB_OPTIONS } from "@/server/content-gen/queue/job-options";
import { requireSuperAdminWriteRateLimited } from "./_auth";

let file: Queue | null = null;
function fileContentGen(): Queue | null {
  if (file) return file;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return null;
  file = new Queue("content-gen", {
    connection: { url: redisUrl },
    defaultJobOptions: CONTENT_GEN_JOB_OPTIONS,
  });
  return file;
}

export async function suspendreJobsEnFilePlan365Action(): Promise<BilanSuspensionPlan365> {
  const session = await requireSuperAdminWriteRateLimited("plan365-suspension", {
    limit: 5,
    windowSec: 60,
  });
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
  return bilan;
}
