/**
 * KB-3 — Server action createEntry.
 *
 * Crée une nouvelle `KnowledgeEntry` (type 'team' par défaut, statut 'draft').
 * Audit log via `ActivityLog` event `kb.created`.
 */

"use server";

import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/client-ip";
import { messageZod } from "@/lib/formulaire/message-zod";
import { ZodError, type ZodIssue } from "zod";
import { ficheDestineeAuPublic, verifierDoctrineTraduction } from "@/lib/knowledge/banned-words";
import { requireAdminWrite } from "./_guards";
import { logKbActivity } from "./_audit";
import { revalidateAdminKbRoutes, revalidatePublicKbRoutes } from "./_revalidate";
import { createEntryInputSchema, type CreateEntryInput } from "./_zod-schemas";
import type {
  KbAudience,
  KbConfidentiality,
  KbDomain,
  KbPipelineStage,
  KbStatus,
  KbType,
} from "../../../../prisma/generated/client";

export interface CreateEntryResult {
  readonly ok: boolean;
  readonly entryId?: string;
  readonly error?: string;
  readonly reason?: string;
  readonly fieldErrors?: Record<string, string[] | undefined>;
  /** Nom, à l'écran, du champ refusé, et la phrase qui l'accompagne. */
  readonly champ?: string;
  readonly message?: string;
}

/** Nom du champ (schéma) → libellé affiché. */
const LIBELLES: Record<string, string> = {
  slug: "Identifiant commun aux deux langues",
  briefMarkdown: "Brief éditorial",
  targetKeyword: "Mot-clé cible",
  targetWordCount: "Objectif mots",
};
const LIBELLES_FR: Record<string, string> = {
  title: "Titre (FR)",
  slug: "Slug FR",
  excerpt: "Extrait (FR)",
  body: "Corps (FR)",
};

/** `translations.0.slug` → champ `slug_fr`, phrase « Slug FR : … ». */
function refusDeChamp(issue: ZodIssue): { champ: string; message: string } {
  const traduction = issue.path[0] === "translations";
  const nom = String(issue.path[traduction ? 2 : 0] ?? "");
  const champ = !traduction ? nom : nom === "body" ? "body_fr_html" : `${nom}_fr`;
  return {
    champ,
    message: messageZod(
      new ZodError([{ ...issue, path: [nom] }]),
      traduction ? LIBELLES_FR : LIBELLES,
    ),
  };
}

export async function createEntryAction(input: CreateEntryInput): Promise<CreateEntryResult> {
  const session = await requireAdminWrite();

  // Validation Zod
  const parsed = createEntryInputSchema.safeParse(input);
  if (!parsed.success) {
    const premier = parsed.error.issues[0];
    return {
      ok: false,
      error: "validation",
      fieldErrors: parsed.error.flatten().fieldErrors,
      ...(premier ? refusDeChamp(premier) : {}),
    };
  }
  const data = parsed.data;

  // Doctrine : une fiche créée directement « en ligne » (ou prête à l'être) doit
  // la respecter. En brouillon / relecture, le contenu reste libre : la porte
  // s'applique à la publication.
  if (
    ["approved", "scheduled", "published", "deprecated"].includes(data.status) &&
    ficheDestineeAuPublic(data)
  ) {
    for (const t of data.translations) {
      const check = verifierDoctrineTraduction(t);
      if (!check.valid) {
        return {
          ok: false,
          error: "banned_words_violation",
          reason: `${t.locale}: ${check.reason ?? "doctrine non respectée"} — créez la fiche en brouillon.`,
        };
      }
    }
  }

  // Unicité slug racine
  const existing = await prisma.knowledgeEntry.findUnique({
    where: { slug: data.slug },
    select: { id: true },
  });
  if (existing) {
    return { ok: false, error: "slug_already_used", champ: "slug" };
  }

  // IP/UA pour audit log (lecture des headers SSR)
  const headerList = await headers();
  const ip = await getClientIp();
  const ua = headerList.get("user-agent");

  try {
    const entry = await prisma.knowledgeEntry.create({
      data: {
        type: data.type as KbType,
        domain: data.domain as KbDomain,
        audience: data.audience as KbAudience,
        confidentiality: data.confidentiality as KbConfidentiality,
        status: data.status as KbStatus,
        pipelineStage: data.pipelineStage as KbPipelineStage,
        slug: data.slug,
        briefMarkdown: data.briefMarkdown ?? null,
        targetWordCount: data.targetWordCount ?? null,
        targetKeyword: data.targetKeyword ?? null,
        createdById: session.userId,
        updatedById: session.userId,
        translations: {
          create: data.translations.map((t) => ({
            locale: t.locale,
            title: t.title,
            slug: t.slug,
            excerpt: t.excerpt ?? null,
            body: t.body ?? "",
            bodyText: t.bodyText ?? null,
            metaTitle: t.metaTitle ?? null,
            metaDescription: t.metaDescription ?? null,
            // bodyJson géré séparément à cause de JsonValue contraint Prisma
            ...(t.bodyJson != null && t.bodyJson !== undefined
              ? { bodyJson: t.bodyJson as object }
              : {}),
          })),
        },
      },
      select: { id: true, type: true },
    });

    await logKbActivity({
      action: "kb.created",
      entryId: entry.id,
      adminUserId: session.userId,
      ipAddress: ip,
      userAgent: ua,
      changes: { type: data.type, slug: data.slug, status: data.status },
    });

    await revalidateAdminKbRoutes(entry.id);
    if (data.status === "published" || data.status === "deprecated") {
      await revalidatePublicKbRoutes(entry.type, data.translations);
    }

    return { ok: true, entryId: entry.id };
  } catch (err) {
    console.error("[kb.createEntry] error", err);
    // Seule autre unicité : (langue, slug) de la traduction.
    if ((err as { code?: string }).code === "P2002") {
      return { ok: false, error: "slug_already_used", champ: "slug_fr" };
    }
    return { ok: false, error: "creation_echouee" };
  }
}
