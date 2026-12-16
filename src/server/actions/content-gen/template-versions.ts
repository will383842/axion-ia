/**
 * Content Generator — restauration d'une ancienne version d'un prompt (admin).
 *
 * L'historique (`ContentTemplateHistory`) fige l'état d'un modèle AVANT chaque
 * édition. « Restaurer » ne rejoue pas l'histoire : l'état courant est figé à son
 * tour (pour pouvoir revenir en arrière de la restauration), puis les champs de
 * l'ancienne version sont recopiés dans le modèle, dont `version` avance et qui
 * redevient actif. Rien n'est supprimé ni réécrit dans l'historique, aucune
 * migration.
 *
 * Trace : qui (`changedBy` du snapshot pré-restauration + `ActivityLog`), quand
 * (`createdAt` / `ActivityLog.createdAt`), et quelle version a été restaurée.
 * Réservé aux rôles `admin` / `super_admin` (pas `editor`).
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/server/content-gen/shared/activity-log";
import { ecrireSnapshotTemplate } from "@/server/content-gen/template-history";
import { requireAdmin, requireAdminWriteRateLimited } from "./_auth";

const IdSchema = z.string().min(1).max(64);

export interface VersionTemplateRow {
  readonly id: string;
  readonly version: number;
  readonly createdAt: Date;
  readonly changedBy: string | null;
  readonly model: string | null;
  readonly apercuSysteme: string;
}

export async function listerVersionsTemplate(
  templateId: string,
): Promise<ReadonlyArray<VersionTemplateRow>> {
  await requireAdmin();
  IdSchema.parse(templateId);
  const rows = await prisma.contentTemplateHistory.findMany({
    where: { templateId },
    orderBy: { version: "desc" },
    take: 50,
  });
  return rows.map((r) => ({
    id: r.id,
    version: r.version,
    createdAt: r.createdAt,
    changedBy: r.changedBy,
    model: r.model,
    apercuSysteme: (r.systemPrompt ?? "").slice(0, 160),
  }));
}

export async function restaurerVersionTemplate(
  templateId: string,
  historyId: string,
): Promise<{ templateId: string; nouvelleVersion: number }> {
  const session = await requireAdminWriteRateLimited("template-restore", {
    limit: 10,
    windowSec: 60,
  });
  if (session.role !== "admin" && session.role !== "super_admin") throw new Error("forbidden");
  IdSchema.parse(templateId);
  IdSchema.parse(historyId);
  try {
    const ancienne = await prisma.contentTemplateHistory.findFirst({
      where: { id: historyId, templateId },
    });
    if (!ancienne) throw new Error("version_introuvable");
    const courant = await prisma.contentTemplate.findUnique({ where: { id: templateId } });
    if (!courant) throw new Error("template_introuvable");

    // Les champs absents (null) du snapshot gardent la valeur courante.
    const data = {
      systemPrompt: ancienne.systemPrompt ?? courant.systemPrompt,
      userPromptTemplate: ancienne.userPromptTemplate ?? courant.userPromptTemplate,
      outputSchemaZod: ancienne.outputSchemaZod ?? courant.outputSchemaZod,
      defaultModel: ancienne.model ?? courant.defaultModel,
      defaultTemperature:
        ancienne.defaultTemperature?.toString() ?? courant.defaultTemperature?.toString() ?? null,
      defaultMaxTokens: ancienne.defaultMaxTokens ?? courant.defaultMaxTokens,
      isActive: true,
      version: courant.version + 1,
    };

    // Fige l'état courant AVANT d'écraser, dans la MÊME transaction que la mise à jour :
    // sans snapshot, pas de restauration (et inversement), jamais l'un sans l'autre.
    await prisma.$transaction(async (tx) => {
      await ecrireSnapshotTemplate(tx, {
        templateId,
        systemPrompt: courant.systemPrompt,
        userPromptTemplate: courant.userPromptTemplate,
        outputSchemaZod: courant.outputSchemaZod,
        model: courant.defaultModel,
        defaultTemperature: courant.defaultTemperature?.toString() ?? null,
        defaultMaxTokens: courant.defaultMaxTokens,
        changedBy: session.userId,
      });
      await tx.contentTemplate.update({ where: { id: templateId }, data });
    });

    await logActivity({
      action: "content-gen.template.restore",
      targetType: "ContentTemplate",
      // `ActivityLog.targetId` est un UUID ; l'id d'un modèle est un cuid → dans `changes`.
      changes: {
        templateId,
        versionRestauree: ancienne.version,
        versionPrecedente: courant.version,
        nouvelleVersion: data.version,
      },
      session,
    }).catch(() => undefined);

    const base = `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/templates`;
    revalidatePath(base);
    revalidatePath(`${base}/${templateId}`);
    return { templateId, nouvelleVersion: data.version };
  } catch (e) {
    Sentry.captureException(e, {
      tags: { area: "content-gen", action: "restaurerVersionTemplate" },
    });
    throw e;
  }
}
