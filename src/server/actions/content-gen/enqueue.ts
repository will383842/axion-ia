/**
 * Content Generator — Enqueue direct (Fix P0-5 + P0-G2 audit opérationnel
 * 2026-05-14).
 *
 * Server Action utilisée par le dashboard pour les "quick actions" § 12.2 :
 *   [Générer landing ville…] [Générer article…] [Générer comparatif…]
 *   [Générer guide pilier…] [Générer FAQ standalone…]
 *
 * Création immédiate d'un ContentGenJob row + enqueue BullMQ. Le worker
 * `content-gen-worker` picke aussitôt. Idempotency = sha256(contentType + ville
 * + keyword + intent + gabarit + département + créneau de 60 s) pour éviter doublons clic.
 */

"use server";

import { refuserH1Impose } from "@/server/content-gen/shared/titre-longueurs";
import * as Sentry from "@sentry/nextjs";
import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ContentType, SearchIntent } from "../../../../prisma/generated/client";
import {
  creneauAntiDoublon,
  lancerGenerationManuelle,
} from "@/server/content-gen/queue/lancement-manuel";
import type { ResultatLancement } from "@/server/content-gen/queue/lancement-manuel-messages";
import { requireAdmin } from "./_auth";
import { refusDeSaisie } from "./_refus-saisie";

// Sprint Final P1-3 — Zod runtime validation des inputs Server Actions.
// `landing_ville` exclu : CLI-only, hors REGISTRY content-gen (generators/index.ts)
// → enqueue direct sur ce type créerait un job « No generator registered ».
const ContentTypeSchema = z.enum([
  "blog_article",
  "blog_from_rss",
  "blog_from_keywords",
  "blog_from_title",
  "comparison",
  "guide_pilier",
  "qa_derived",
  "faq_standalone",
  "barometer_insight",
]);
// B5 (CONTENT-GEN-UX 2026) — aligné sur l'enum DB `SearchIntent` (8 valeurs).
// Avant : la liste contenait `commercial` (valeur INEXISTANTE en DB) et omettait
// `commercial_investigation` + les 3 intents 2026 (voice_search/ai_overview/
// featured_snippet). Le dropdown « Tester » de /templates/[id] propose
// `commercial_investigation` → la validation Zod throwait. Doit lister TOUTES
// les valeurs de l'enum Prisma `SearchIntent` pour ne plus rejeter.
const SearchIntentSchema = z.enum([
  "informational",
  "commercial_investigation",
  "transactional",
  "navigational",
  "local",
  "voice_search",
  "ai_overview",
  "featured_snippet",
]);
const EnqueueDirectGenInputSchema = z
  .object({
    contentType: ContentTypeSchema,
    targetSearchIntent: SearchIntentSchema,
    anchorVilleSlug: z
      .string()
      .max(120)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .optional(),
    anchorRegionSlug: z.string().min(1).max(120).optional(),
    anchorDepartementCode: z.string().min(2).max(5).optional(),
    primaryKeyword: z.string().max(500).optional(),
    title: z.string().max(500).optional(),
    templateId: z.string().min(1).max(64).optional(),
  })
  .strict();

const REFUS_PAR_CHAMP: Record<string, string> = {
  anchorVilleSlug:
    "Ville : écrivez son identifiant en minuscules, sans espace ni accent (ex. lyon).",
};

export interface EnqueueDirectGenInput {
  readonly contentType: ContentType;
  readonly targetSearchIntent: SearchIntent;
  readonly anchorVilleSlug?: string;
  readonly anchorRegionSlug?: string;
  readonly anchorDepartementCode?: string;
  readonly primaryKeyword?: string;
  readonly title?: string;
  readonly templateId?: string;
}

/**
 * Enqueue 1 job de génération unitaire (pas via campagne).
 *
 * Utilisé pour les quick actions dashboard ET pour /templates/[id] "Tester avec ce template" ET
 * pour l'article du baromètre. Un refus métier est RENVOYÉ `{ ok:false, message }` (Next masque le
 * texte d'une erreur levée) ; une erreur technique reste levée.
 */
export async function enqueueDirectGen(input: EnqueueDirectGenInput): Promise<ResultatLancement> {
  try {
    const session = await requireAdmin();
    // Sprint Final P1-3 — Zod runtime validation.
    const saisie = EnqueueDirectGenInputSchema.safeParse(input);
    if (!saisie.success) {
      return { ok: false, message: refusDeSaisie(saisie.error, REFUS_PAR_CHAMP) };
    }
    const refus = refuserH1Impose(input.contentType, input.primaryKeyword ?? input.title);
    if (refus) return { ok: false, message: refus };

    // Anti-doublon clic : slot 60s sur (type + ville + région + département + gabarit + mot-clé +
    // titre + intention). Avant : tester deux gabarits dans la même minute rendait le job du premier.
    const idemSource = [
      input.contentType,
      input.anchorVilleSlug ?? "",
      input.anchorRegionSlug ?? "",
      input.anchorDepartementCode ?? "",
      input.templateId ?? "",
      input.primaryKeyword ?? "",
      input.title ?? "",
      input.targetSearchIntent,
      creneauAntiDoublon(),
    ].join("::");
    const idempotencyKey = crypto
      .createHash("sha256")
      .update(idemSource)
      .digest("hex")
      .slice(0, 32);

    const inputPayload: Record<string, unknown> = {};
    if (input.primaryKeyword) inputPayload["primaryKeyword"] = input.primaryKeyword;
    if (input.title) inputPayload["title"] = input.title;

    const res = await lancerGenerationManuelle({
      idempotencyKey,
      donnees: {
        contentType: input.contentType,
        status: "queued",
        priority: 3, // user-initiated > campagnes (5)
        ...(input.templateId ? { templateId: input.templateId } : {}),
        ...(input.anchorVilleSlug ? { anchorVilleSlug: input.anchorVilleSlug } : {}),
        ...(input.anchorRegionSlug ? { anchorRegionSlug: input.anchorRegionSlug } : {}),
        ...(input.anchorDepartementCode
          ? { anchorDepartementCode: input.anchorDepartementCode }
          : {}),
        inputPayload: inputPayload as never,
        targetLocale: "fr",
        targetSearchIntent: input.targetSearchIntent,
        primaryProvider: "openai",
        fallbackProvider: "anthropic",
        createdBy: session.userId,
      },
      chargeFile: (jobId) => ({
        contentGenJobId: jobId,
        contentType: input.contentType,
        targetSearchIntent: input.targetSearchIntent,
        inputPayload,
        // B4 — propage le templateId choisi (bouton « Tester ») : le worker teste CE gabarit.
        ...(input.templateId ? { templateId: input.templateId } : {}),
      }),
    });

    if (res.ok) {
      revalidatePath(`/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen`);
      revalidatePath(`/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/jobs`);
    }
    return res;
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "enqueueDirectGen" } });
    throw e;
  }
}
