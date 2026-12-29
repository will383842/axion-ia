/**
 * KB-4 — rollbackVersionAction.
 * Crée nouvelle version n+1 = copie d'une version antérieure n-K (append-only).
 * Si la fiche est en ligne (`published`), ses pages publiques sont vidées du cache.
 */

"use server";

import { z } from "zod";
import { headers } from "next/headers";
import { ficheDestineeAuPublic, verifierDoctrineTraduction } from "@/lib/knowledge/banned-words";
import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/client-ip";
import { requireAdminPublish } from "./_guards";
import { logKbActivity } from "./_audit";
import { revalidateAdminKbRoutes, revalidatePublicKbRoutes } from "./_revalidate";

const inputSchema = z.object({
  entryId: z.string().uuid(),
  versionId: z.string().uuid(),
});

export interface RollbackResult {
  readonly ok: boolean;
  readonly newVersionId?: string;
  readonly error?: string;
  readonly reason?: string;
}

export async function rollbackVersionAction(input: {
  entryId: string;
  versionId: string;
}): Promise<RollbackResult> {
  const session = await requireAdminPublish();
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "validation" };

  const targetVersion = await prisma.knowledgeVersion.findUnique({
    where: { id: parsed.data.versionId },
    select: { entryId: true, version: true, snapshotJson: true },
  });
  if (!targetVersion || targetVersion.entryId !== parsed.data.entryId) {
    return { ok: false, error: "version_not_found" };
  }

  const lastVersion = await prisma.knowledgeVersion.findFirst({
    where: { entryId: parsed.data.entryId, translationId: null },
    orderBy: { version: "desc" },
    select: { version: true },
  });
  const nextVersion = (lastVersion?.version ?? 0) + 1;

  const headerList = await headers();
  const ip = await getClientIp();
  const ua = headerList.get("user-agent");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const snapshot = targetVersion.snapshotJson as any;
  if (!snapshot || typeof snapshot !== "object" || !snapshot.entry) {
    return { ok: false, error: "snapshot_invalid" };
  }

  // Doctrine : revenir à un ancien texte ne remet pas un interdit en ligne.
  const fiche = await prisma.knowledgeEntry.findUnique({
    where: { id: parsed.data.entryId },
    select: {
      status: true,
      audience: true,
      confidentiality: true,
      type: true,
      slug: true,
      // Lues AVANT le retour : ce sont les anciennes adresses.
      translations: { select: { id: true, locale: true, slug: true } },
    },
  });
  if (
    fiche &&
    ["approved", "scheduled", "published", "deprecated"].includes(fiche.status) &&
    ficheDestineeAuPublic(fiche)
  ) {
    for (const t of snapshot.translations ?? []) {
      const check = verifierDoctrineTraduction(t);
      if (!check.valid) {
        return {
          ok: false,
          error: "banned_words_violation",
          reason: check.reason ?? "doctrine",
        };
      }
    }
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const newVersion = await tx.knowledgeVersion.create({
        data: {
          entryId: parsed.data.entryId,
          version: nextVersion,
          snapshotJson: snapshot as object,
          createdById: session.userId,
        },
        select: { id: true },
      });

      await tx.knowledgeEntry.update({
        where: { id: parsed.data.entryId },
        data: {
          slug: snapshot.entry.slug,
          briefMarkdown: snapshot.entry.briefMarkdown ?? null,
          targetKeyword: snapshot.entry.targetKeyword ?? null,
          targetWordCount: snapshot.entry.targetWordCount ?? null,
          updatedById: session.userId,
        },
      });

      for (const t of snapshot.translations ?? []) {
        await tx.knowledgeTranslation.update({
          where: { id: t.id },
          data: {
            title: t.title,
            slug: t.slug,
            excerpt: t.excerpt ?? null,
            body: t.body,
            bodyText: t.bodyText ?? null,
            metaTitle: t.metaTitle ?? null,
            metaDescription: t.metaDescription ?? null,
          },
        });
      }

      return { newVersionId: newVersion.id };
    });

    await logKbActivity({
      action: "kb.updated",
      entryId: parsed.data.entryId,
      adminUserId: session.userId,
      ipAddress: ip,
      userAgent: ua,
      changes: {
        rolledBackToVersion: targetVersion.version,
        newVersionId: result.newVersionId,
      },
    });

    // Vider le cache est au mieux : le retour est déjà enregistré.
    try {
      await revalidateAdminKbRoutes(parsed.data.entryId);
      // Un brouillon ne vide rien de public.
      if (fiche?.status === "published") {
        // Ancienne ET nouvelle adresse : le retour peut changer le slug.
        const adresses = fiche.translations.map(({ locale, slug }) => ({
          locale: locale as string,
          slug,
        }));
        for (const t of snapshot.translations ?? []) {
          const avant = fiche.translations.find((a) => a.id === t.id);
          if (avant) adresses.push({ locale: avant.locale, slug: t.slug });
        }
        if (snapshot.entry.slug !== fiche.slug) {
          adresses.push(
            { locale: "fr", slug: fiche.slug },
            { locale: "fr", slug: snapshot.entry.slug },
          );
        }
        await revalidatePublicKbRoutes(fiche.type, adresses);
      }
    } catch (err) {
      console.error("[kb.rollbackVersion] cache non vidé", err);
    }

    return { ok: true, newVersionId: result.newVersionId };
  } catch (err) {
    console.error("[kb.rollbackVersion] error", err);
    return { ok: false, error: err instanceof Error ? err.message : "unknown" };
  }
}
