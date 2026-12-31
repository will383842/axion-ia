"use server";

import { refuserH1Impose } from "@/server/content-gen/shared/titre-longueurs";
import * as Sentry from "@sentry/nextjs";
import crypto from "node:crypto";
import { z } from "zod";
import type { ContentType, SearchIntent } from "../../../../prisma/generated/client";
import {
  creneauAntiDoublon,
  lancerGenerationManuelle,
} from "@/server/content-gen/queue/lancement-manuel";
import type { ResultatLancement } from "@/server/content-gen/queue/lancement-manuel-messages";
import { requireAdminWriteRateLimited } from "./_auth";
import { identifiantVille, REFUS_VILLE } from "./_ville-saisie";

// `landing_ville` exclu : CLI-only, hors REGISTRY content-gen (generators/index.ts)
// → un dispatch ad-hoc sur ce type créerait un job « No generator registered ».
const CONTENT_TYPE_VALUES = [
  "blog_article",
  "blog_from_rss",
  "blog_from_keywords",
  "blog_from_title",
  "comparison",
  "guide_pilier",
  "qa_derived",
  "faq_standalone",
] as const;

// B5 (CONTENT-GEN-UX 2026) — aligné sur l'enum DB `SearchIntent` (8 valeurs),
// comme `enqueue.ts`. Avant : `commercial` (valeur INEXISTANTE en DB) et omettait
// `commercial_investigation` + les 3 intents 2026 (voice_search/ai_overview/
// featured_snippet) → la validation Zod throwait dès qu'un de ces intents passait.
const SEARCH_INTENT_VALUES = [
  "informational",
  "commercial_investigation",
  "transactional",
  "navigational",
  "local",
  "voice_search",
  "ai_overview",
  "featured_snippet",
] as const;

const AdHocJobSchema = z.object({
  contentType: z.enum(CONTENT_TYPE_VALUES),
  anchorVilleSlug: z.string().max(100).optional(),
  searchIntent: z.enum(SEARCH_INTENT_VALUES).optional(),
  campaignId: z.string().cuid().optional(),
  // Titre / mot-clé imposé (optionnel). Si fourni, il est écrit dans
  // inputPayload.primaryKeyword → le worker NE pioche PAS dans le pool de seeds
  // et le générateur (blog_from_title en tête) l'utilise comme sujet imposé.
  // Vide → fallback historique = sélection auto d'un seed (rotation lastUsedAt).
  title: z.string().trim().min(1).max(140).optional(),
});

export type AdHocJobInput = z.infer<typeof AdHocJobSchema>;

export async function dispatchAdHocJob(input: AdHocJobInput): Promise<ResultatLancement> {
  const session = await requireAdminWriteRateLimited("dispatch-adhoc-job", { limit: 10 });
  const data = AdHocJobSchema.parse(input);
  const ville = data.anchorVilleSlug ? identifiantVille(data.anchorVilleSlug) : undefined;
  if (data.anchorVilleSlug && !ville) return { ok: false, message: REFUS_VILLE };
  const refus = refuserH1Impose(data.contentType, data.title);
  if (refus) return { ok: false, message: refus };
  const correlationId = crypto.randomUUID();
  const intention = data.searchIntent ?? "informational";
  // Anti-double-clic : même utilisateur, type, ville, titre, intention et campagne dans la même
  // minute = même clé (avant : l'horodatage à la milliseconde rendait chaque clic unique).
  const idempotencyKey = crypto
    .createHash("sha256")
    .update(
      [
        "adhoc",
        session.userId,
        creneauAntiDoublon(),
        data.contentType,
        ville ?? "",
        data.title ?? "",
        intention,
        data.campaignId ?? "",
      ].join("::"),
    )
    .digest("hex")
    .slice(0, 32);

  const inputPayload = {
    adhoc: true,
    dispatchedBy: session.userId,
    // Si présent → sujet imposé (court-circuite la sélection de seed du worker).
    ...(data.title ? { primaryKeyword: data.title } : {}),
  };

  try {
    return await lancerGenerationManuelle({
      idempotencyKey,
      donnees: {
        contentType: data.contentType as ContentType,
        status: "queued",
        priority: 10,
        correlationId,
        inputPayload,
        targetLocale: "fr",
        targetSearchIntent: intention as SearchIntent,
        primaryProvider: "openai",
        fallbackProvider: "anthropic",
        ...(ville ? { anchorVilleSlug: ville } : {}),
        ...(data.campaignId ? { campaignId: data.campaignId } : {}),
      },
      chargeFile: (jobId) => ({
        contentGenJobId: jobId,
        contentType: data.contentType,
        targetSearchIntent: intention,
        inputPayload,
      }),
    });
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "dispatchAdHocJob" } });
    throw e;
  }
}
